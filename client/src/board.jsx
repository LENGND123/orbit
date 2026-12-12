import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowUp,
  Archive,
  CalendarDays,
  CheckCircle2,
  Circle,
  CircleDashed,
  CircleDot,
  GripVertical,
  LayoutGrid,
  List,
  MousePointer2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { MotionConfig, motion } from 'framer-motion';
import { api } from './session';
import { demo } from './demo';
import { useLiveBoard } from './live';
import TaskExtras, { Subtasks } from './task-extras';
import Commands from './commands';
import { BoardSummary } from './ai';
import Columns from './columns';
import { groupTasksByDate, sortDateGroups } from './board-utils';
const Markdown = lazy(() => import('react-markdown'));

const phases = [CircleDashed, CircleDot, Circle, CheckCircle2];
const message = (error) =>
  error.response?.data?.error?.message || 'Orbit could not save your changes. Try again.';
const initials = (name) =>
  name
    ?.split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

function Card({ task, people, edit, canWrite }) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task._id, disabled: !canWrite });
  const person = people.find((item) => item._id === task.assignedTo);
  return (
    <article
      className="task-card"
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 2 : undefined,
      }}
    >
      <div className="card-top">
        <button className="task-title" onClick={() => edit(task)}>
          {task.title}
        </button>
        {canWrite && (
          <button
            className="grip"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Move ${task.title}`}
          >
            <GripVertical size={16} />
          </button>
        )}
      </div>
      <div className="card-meta">
        <div className="chips">
          {task.labels?.map((label) => (
            <span className="chip" key={label}>
              {label}
            </span>
          ))}
          {['High', 'Urgent'].includes(task.priority) && (
            <span className="priority">
              <ArrowUp size={13} />
              {task.priority}
            </span>
          )}
        </div>
        {person && (
          <span className="avatar" title={person.name} aria-label={person.name}>
            {initials(person.name)}
          </span>
        )}
      </div>
    </article>
  );
}

function Lane({ column, tasks, people, canWrite, edit, add, index }) {
  const { setNodeRef, isOver } = useDroppable({ id: column._id });
  const Icon = phases[index % phases.length];
  return (
    <section ref={setNodeRef} className={`lane ${isOver ? 'over' : ''}`} aria-label={column.name}>
      <header>
        <Icon size={17} aria-hidden="true" />
        <h2>{column.name}</h2>
        <span className="count">{tasks.length}</span>
        {canWrite && (
          <button
            className="lane-plus"
            onClick={() => add(column)}
            aria-label={`Add task to ${column.name}`}
          >
            <Plus size={17} />
          </button>
        )}
      </header>
      <SortableContext items={tasks.map((task) => task._id)} strategy={verticalListSortingStrategy}>
        {tasks.map((task) => (
          <Card key={task._id} {...{ task, people, canWrite, edit }} />
        ))}
      </SortableContext>
      {tasks.length === 0 && <p className="lane-empty">Drop a task here to move it.</p>}
      {canWrite && (
        <button className="add-card" onClick={() => add(column)}>
          <Plus size={16} /> Add task
        </button>
      )}
    </section>
  );
}

function TaskDialog({
  task,
  board,
  onClose,
  onSave,
  onMove,
  canWrite,
  extrasPath,
  revision,
  projectId,
  onArchive,
}) {
  const dialog = useRef(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [description, setDescription] = useState(task.description || '');
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const raw = Object.fromEntries(form);
    const payload = {
      title: raw.title,
      description: raw.description,
      priority: raw.priority,
      assignedTo: raw.assignedTo || null,
      dueDate: raw.dueDate ? new Date(raw.dueDate + 'T00:00:00Z').toISOString() : null,
      labels: [
        ...new Set(
          raw.labels
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
        ),
      ],
      subtasks: form
        .getAll('subtask')
        .map((title, index) => ({ title: title.trim(), done: form.has(`subtask-done-${index}`) }))
        .filter((item) => item.title),
    };
    try {
      await onSave(task, payload);
      if (raw.columnId !== task.columnId && task._id) await onMove(task._id, raw.columnId, null);
      onClose();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="drawer"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-labelledby="task-heading"
    >
      <form onSubmit={submit}>
        <header>
          <h2 id="task-heading">{task._id ? 'Task details' : 'New task'}</h2>
          <button type="button" onClick={onClose} aria-label="Close task">
            <X size={20} />
          </button>
        </header>
        <fieldset disabled={!canWrite || busy}>
          <label>
            Title
            <input name="title" required defaultValue={task.title} maxLength={180} autoFocus />
          </label>
          {canWrite && (
            <label>
              Description <span className="muted">Markdown supported</span>
              <textarea
                name="description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={5}
                maxLength={20000}
              />
            </label>
          )}
          {description && (
            <details className="markdown">
              <summary>{canWrite ? 'Preview description' : 'Description'}</summary>
              <Suspense fallback={<p role="status">Opening description preview…</p>}>
                <Markdown
                  skipHtml
                  allowedElements={[
                    'p',
                    'strong',
                    'em',
                    'ul',
                    'ol',
                    'li',
                    'code',
                    'pre',
                    'a',
                    'blockquote',
                    'h1',
                    'h2',
                    'h3',
                    'h4',
                    'hr',
                  ]}
                  unwrapDisallowed
                >
                  {description}
                </Markdown>
              </Suspense>
            </details>
          )}
          <div className="form-pair">
            <label>
              Column
              <select name="columnId" defaultValue={task.columnId} disabled={!task._id}>
                {board.columns.map((column) => (
                  <option key={column._id} value={column._id}>
                    {column.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select name="priority" defaultValue={task.priority || 'Normal'}>
                {['Low', 'Normal', 'High', 'Urgent'].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Assignee
              <select name="assignedTo" defaultValue={task.assignedTo || ''}>
                <option value="">Unassigned</option>
                {board.workspace.members.map(
                  ({ user }) =>
                    user && (
                      <option key={user._id} value={user._id}>
                        {user.name}
                      </option>
                    ),
                )}
              </select>
            </label>
            <label>
              Due date
              <input type="date" name="dueDate" defaultValue={task.dueDate?.slice(0, 10)} />
            </label>
          </div>
          <label>
            Labels <span className="muted">(separate with commas)</span>
            <input name="labels" defaultValue={task.labels?.join(', ')} />
          </label>
          <Subtasks initial={task.subtasks} canWrite={canWrite} projectId={projectId} />
        </fieldset>
        {error && <p role="alert">{error}</p>}
        {canWrite && (
          <div className="dialog-actions">
            {task._id && onArchive && (
              <button className="danger-button" type="button" onClick={() => onArchive(task)}>
                <Archive size={16} /> Archive task
              </button>
            )}
            <button className="primary" disabled={busy}>
              {busy ? 'Saving…' : task._id ? 'Save changes' : 'Create task'}
            </button>
          </div>
        )}
      </form>
      {extrasPath && (
        <TaskExtras
          endpoint={extrasPath}
          members={board.workspace.members}
          canWrite={canWrite}
          revision={revision}
        />
      )}
    </dialog>
  );
}

function reorder(tasks, id, columnId, beforeId, status) {
  const item = tasks.find((task) => task._id === id);
  if (!item) return tasks;
  const next = tasks.filter((task) => task._id !== id);
  const index = beforeId ? next.findIndex((task) => task._id === beforeId) : -1;
  next.splice(index < 0 ? next.length : index, 0, { ...item, columnId, status });
  return next;
}

export default function Board({ sample = false, embedded = false }) {
  const { projectId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const endpoint = `/projects/${projectId}`;
  const [board, setBoard] = useState(sample ? demo : null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState('');
  const [assignee, setAssignee] = useState('');
  const [label, setLabel] = useState('');
  const [due, setDue] = useState('');
  const [revision, setRevision] = useState(0);
  const [commands, setCommands] = useState('');
  const [summary, setSummary] = useState(false);
  const [columnSettings, setColumnSettings] = useState(false);
  const [view, setView] = useState('board');
  const [undo, setUndo] = useState(null);
  const search = useRef(null);
  const loading = useRef(false);
  const needsReload = useRef(false);
  const request = useRef(0);
  const reload = useCallback(async () => {
    const version = ++request.current;
    const { data } = await api.get(endpoint, {
      params: {
        limit: 100,
        q: query.trim() || undefined,
        priority: priority || undefined,
        assignee: assignee || undefined,
        label: label || undefined,
        due: due || undefined,
      },
    });
    if (version === request.current) setBoard(data.data);
  }, [endpoint, query, priority, assignee, label, due]);
  const live = useLiveBoard(sample ? null : projectId, (event) => {
    if (event) setNotice(event.task ? `Task ${event.kind}. ${event.task.title}.` : event.kind);
    setRevision((value) => value + 1);
    if (loading.current) needsReload.current = true;
    else reload().catch((failure) => setError(message(failure)));
  });
  useEffect(() => {
    if (sample) return;
    const timer = setTimeout(() => reload().catch((failure) => setError(message(failure))), 120);
    return () => {
      clearTimeout(timer);
      request.current += 1;
    };
  }, [sample, reload]);
  useEffect(() => {
    const id = params.get('task');
    if (!board || !id || sample) return;
    const task = board.tasks.find((item) => item._id === id);
    setParams({}, { replace: true });
    if (task) setEditing(task);
    else
      api
        .get(`${endpoint}/tasks/${encodeURIComponent(id)}`)
        .then(({ data }) => setEditing(data.data.task))
        .catch((failure) => setError(message(failure)));
  }, [board, endpoint, params, sample, setParams]);
  useEffect(() => {
    if (!board || editing || commands || summary || columnSettings) return;
    function key(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommands('palette');
        return;
      }
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.target.closest('input, textarea, select, [contenteditable]')
      )
        return;
      if (event.key === 'c' && board.role !== 'Viewer')
        setEditing({ columnId: board.columns[0]._id });
      if (event.key === '/') {
        event.preventDefault();
        search.current?.focus();
      }
      if (event.key === '?') setCommands('help');
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [board, commands, editing, summary, columnSettings]);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!board)
    return (
      <section className="intro">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button
              onClick={() => {
                setError('');
                reload().catch((failure) => setError(message(failure)));
              }}
            >
              Try again
            </button>
          </>
        ) : (
          <p role="status">Opening project board…</p>
        )}
      </section>
    );
  const canWrite = board.role !== 'Viewer';
  const people = board.workspace.members.map(({ user }) => user).filter(Boolean);
  const labels = board.labels ?? [...new Set(board.tasks.flatMap((task) => task.labels || []))];
  const filter = (task) =>
    `${task.title} ${task.description}`.toLowerCase().includes(query.trim().toLowerCase()) &&
    (!priority || task.priority === priority) &&
    (!assignee || task.assignedTo === assignee) &&
    (!label || task.labels.includes(label)) &&
    (!due ||
      (task.status !== 'done' &&
        task.dueDate &&
        task.dueDate.slice(0, 10) < new Date().toISOString().slice(0, 10)));
  async function move(id, columnId, beforeId) {
    if (loading.current) return;
    loading.current = true;
    setError('');
    const old = board.tasks;
    const lane = board.columns.find((column) => column._id === columnId);
    setBoard((current) => ({
      ...current,
      tasks: reorder(current.tasks, id, columnId, beforeId, lane?.status),
    }));
    try {
      if (!sample) await api.post(`${endpoint}/tasks/${id}/move`, { columnId, beforeId });
      setNotice(`Moved task to ${lane?.name}.`);
    } catch (failure) {
      setBoard((current) => ({ ...current, tasks: old }));
      throw failure;
    } finally {
      loading.current = false;
      if (needsReload.current) {
        needsReload.current = false;
        reload().catch((failure) => setError(message(failure)));
      }
    }
  }
  function dragEnd({ active, over }) {
    if (!over || active.id === over.id) return;
    const target = board.tasks.find((task) => task._id === over.id);
    const source = board.tasks.find((task) => task._id === active.id);
    const columnId = target?.columnId || over.id;
    if (!source || !board.columns.some((column) => column._id === columnId)) return;
    const siblings = board.tasks.filter((task) => task.columnId === columnId);
    const targetIndex = siblings.indexOf(target);
    const beforeId = target
      ? source.columnId === columnId && siblings.indexOf(source) < targetIndex
        ? siblings[targetIndex + 1]?._id || null
        : target._id
      : null;
    move(active.id, columnId, beforeId).catch((failure) => setError(message(failure)));
  }
  async function save(task, changes) {
    const result = sample
      ? { ...task, ...changes, _id: task._id || crypto.randomUUID() }
      : (
          await (task._id
            ? api.patch(`${endpoint}/tasks/${task._id}`, changes)
            : api.post(`${endpoint}/tasks`, { ...changes, columnId: task.columnId }))
        ).data.data;
    setBoard((current) => ({
      ...current,
      total:
        (current.total ?? current.tasks.length) +
        (task._id || current.tasks.some((item) => item._id === result._id) ? 0 : 1),
      tasks:
        task._id || current.tasks.some((item) => item._id === result._id)
          ? current.tasks.map((item) => (item._id === result._id ? result : item))
          : [...current.tasks, result],
    }));
    setNotice(task._id ? 'Task changes saved.' : 'Task created.');
  }
  async function archive(task) {
    setEditing(null);
    setBoard((current) => ({
      ...current,
      tasks: current.tasks.filter((item) => item._id !== task._id),
    }));
    setUndo(task);
    if (!sample) {
      try {
        await api.post(`${endpoint}/tasks/${task._id}/archive`, { archived: true });
      } catch (failure) {
        setBoard((current) => ({ ...current, tasks: [...current.tasks, task] }));
        setUndo(null);
        setError(message(failure));
      }
    }
  }
  async function restore() {
    if (!undo) return;
    const task = undo;
    setUndo(null);
    setBoard((current) => ({ ...current, tasks: [...current.tasks, task] }));
    if (!sample) {
      try {
        await api.post(`${endpoint}/tasks/${task._id}/archive`, { archived: false });
      } catch (failure) {
        setBoard((current) => ({
          ...current,
          tasks: current.tasks.filter((item) => item._id !== task._id),
        }));
        setError(message(failure));
      }
    }
  }
  async function loadMore() {
    const version = request.current;
    try {
      const { data } = await api.get(endpoint, {
        params: {
          offset: board.tasks.length,
          limit: 100,
          q: query.trim() || undefined,
          priority: priority || undefined,
          assignee: assignee || undefined,
          label: label || undefined,
          due: due || undefined,
        },
      });
      if (version !== request.current) return;
      setBoard((current) => ({
        ...current,
        tasks: [
          ...new Map(
            [...current.tasks, ...data.data.tasks].map((task) => [task._id, task]),
          ).values(),
        ],
        total: data.data.total,
      }));
    } catch (failure) {
      setError(message(failure));
    }
  }
  async function saveColumns(ids) {
    if (!sample) await api.put(`${endpoint}/columns/order`, { ids });
    setBoard((current) => ({
      ...current,
      columns: ids.map((id) => current.columns.find((column) => column._id === id)).filter(Boolean),
    }));
    setNotice('Columns reordered.');
  }
  async function createColumn(fields) {
    const column = sample
      ? { ...fields, _id: crypto.randomUUID() }
      : (await api.post(`${endpoint}/columns`, fields)).data.data;
    setBoard((current) => ({
      ...current,
      columns: current.columns.some((item) => item._id === column._id)
        ? current.columns
        : [...current.columns, column],
    }));
    setNotice('Column created.');
  }
  const add = (column) => setEditing({ columnId: column._id });
  const actions = [
    ...(canWrite ? [{ label: 'Create a task', keys: 'C', run: () => add(board.columns[0]) }] : []),
    {
      label: 'Search tasks',
      keys: '/',
      run: () => requestAnimationFrame(() => search.current?.focus()),
    },
    { label: 'Show keyboard shortcuts', keys: '?', run: () => setCommands('help') },
    ...(!sample
      ? [{ label: 'Open analytics', run: () => navigate(`/app/projects/${projectId}/analytics`) }]
      : []),
    ...(!sample && canWrite ? [{ label: 'Summarize board', run: () => setSummary(true) }] : []),
    ...(canWrite ? [{ label: 'Manage columns', run: () => setColumnSettings(true) }] : []),
  ];
  return (
    <MotionConfig reducedMotion="user">
      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        onPointerMove={live.pointer}
        className={`board-frame ${embedded ? 'embedded' : ''}`}
      >
        <div className="board-top">
          <div>
            {!embedded && (
              <Link className="muted" to={sample ? '/' : '/app'}>
                {sample ? 'Orbit' : 'Workspaces'}
              </Link>
            )}
            <p className="eyebrow">
              <LayoutGrid size={14} /> {board.workspace.name}
            </p>
            {embedded ? <h2>{board.project.name}</h2> : <h1>{board.project.name}</h1>}
          </div>
          <div className="board-actions">
            {!sample && (
              <span className="live-status" role="status">
                {live.connected ? `${live.people.length} online` : 'Live sync offline'}
              </span>
            )}
            {!sample && <Link to={`/app/projects/${projectId}/analytics`}>Analytics</Link>}
            {!sample && canWrite && (
              <button type="button" onClick={() => setSummary(true)}>
                Summarize
              </button>
            )}
            <button type="button" onClick={() => setCommands('palette')}>
              Commands
            </button>
            <div className="avatar-row">
              {people.slice(0, 5).map((person) => {
                const online = live.people.some((user) => user.id === person._id);
                const label = person.name + (online ? ', online' : '');
                return (
                  <span
                    key={person._id}
                    title={label}
                    aria-label={label}
                    className={`avatar ${online ? 'online' : ''}`}
                  >
                    {initials(person.name)}
                  </span>
                );
              })}
            </div>
            {canWrite && (
              <button className="primary" onClick={() => add(board.columns[0])}>
                <Plus size={16} /> New task
              </button>
            )}
          </div>
        </div>
        <div className="board-tools">
          <label className="search-field">
            <Search size={17} />
            <input
              ref={search}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              maxLength={100}
              placeholder="Search tasks"
              aria-label="Search tasks"
            />
          </label>
          <select
            aria-label="Filter by priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          >
            <option value="">All priorities</option>
            {['Low', 'Normal', 'High', 'Urgent'].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            aria-label="Filter by assignee"
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
          >
            <option value="">All assignees</option>
            {people.map((person) => (
              <option value={person._id} key={person._id}>
                {person.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by label"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          >
            <option value="">All labels</option>
            {labels.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            aria-label="Filter by due date"
            value={due}
            onChange={(event) => setDue(event.target.value)}
          >
            <option value="">Any due date</option>
            <option value="overdue">Overdue</option>
          </select>
          <div className="view-switcher" aria-label="Choose project view">
            <button
              className={view === 'board' ? 'active' : ''}
              onClick={() => setView('board')}
              aria-pressed={view === 'board'}
            >
              <LayoutGrid size={16} /> Board
            </button>
            <button
              className={view === 'list' ? 'active' : ''}
              onClick={() => setView('list')}
              aria-pressed={view === 'list'}
            >
              <List size={16} /> List
            </button>
            <button
              className={view === 'calendar' ? 'active' : ''}
              onClick={() => setView('calendar')}
              aria-pressed={view === 'calendar'}
            >
              <CalendarDays size={16} /> Calendar
            </button>
          </div>
        </div>
        {(query || priority || assignee || label || due) && !board.tasks.some(filter) && (
          <p className="filter-empty" role="status">
            No tasks match those filters.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <p className="sr-only" role="status">
          {notice}
        </p>
        {view === 'board' && (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragEnd={dragEnd}
            accessibility={{
              announcements: {
                onDragStart: ({ active }) =>
                  `Picked up ${board.tasks.find((task) => task._id === active.id)?.title || 'task'}.`,
                onDragOver: ({ over }) => {
                  if (!over) return 'Outside the board columns.';
                  const target = board.tasks.find((task) => task._id === over.id);
                  const lane = board.columns.find(
                    (column) => column._id === (target?.columnId || over.id),
                  );
                  return target ? `Over ${target.title} in ${lane?.name}.` : `Over ${lane?.name}.`;
                },
                onDragEnd: ({ over }) =>
                  over ? 'Dropped task.' : 'Task stayed in its original position.',
                onDragCancel: () => 'Move canceled.',
              },
            }}
          >
            <div className="lanes">
              {board.columns.map((column, index) => (
                <Lane
                  key={column._id}
                  {...{ column, index, people, canWrite, add }}
                  edit={setEditing}
                  tasks={board.tasks.filter((task) => task.columnId === column._id && filter(task))}
                />
              ))}
            </div>
          </DndContext>
        )}
        {view === 'list' && (
          <div className="task-list-view">
            {board.tasks.filter(filter).map((task) => {
              const column = board.columns.find((item) => item._id === task.columnId);
              const person = people.find((item) => item._id === task.assignedTo);
              return (
                <button key={task._id} onClick={() => setEditing(task)}>
                  <span>
                    <strong>{task.title}</strong>
                    <small>{column?.name || 'Unsorted'}</small>
                  </span>
                  <span>
                    {task.priority}
                    <small>{person?.name || 'Unassigned'}</small>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {view === 'calendar' && (
          <div className="calendar-view">
            {sortDateGroups(groupTasksByDate(board.tasks.filter(filter))).map(([date, tasks]) => (
              <section key={date}>
                <h2>
                  {date === 'No due date'
                    ? date
                    : new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
                        dateStyle: 'medium',
                        timeZone: 'UTC',
                      })}
                </h2>
                {tasks.map((task) => (
                  <button key={task._id} onClick={() => setEditing(task)}>
                    {task.title}
                  </button>
                ))}
              </section>
            ))}
          </div>
        )}
        {undo && (
          <div className="undo-toast" role="status">
            <span>“{undo.title}” archived.</span>
            <button onClick={restore}>Undo</button>
          </div>
        )}
        {!sample && board.tasks.length < board.total && (
          <button onClick={loadMore}>Load more tasks</button>
        )}
        {editing && (
          <TaskDialog
            key={editing._id || editing.columnId}
            task={editing}
            board={board}
            canWrite={canWrite}
            onSave={save}
            onMove={move}
            onClose={() => setEditing(null)}
            extrasPath={!sample && editing._id ? `${endpoint}/tasks/${editing._id}` : null}
            revision={revision}
            projectId={sample ? null : projectId}
            onArchive={archive}
          />
        )}
        {commands && (
          <Commands
            key={commands}
            actions={actions}
            mode={commands}
            close={() => setCommands('')}
          />
        )}
        {summary && <BoardSummary projectId={projectId} onClose={() => setSummary(false)} />}
        {columnSettings && (
          <Columns
            columns={board.columns}
            persist={saveColumns}
            create={createColumn}
            close={() => setColumnSettings(false)}
          />
        )}
        {Object.values(live.cursors).map((cursor) => (
          <span
            key={cursor.socketId}
            className="remote-cursor"
            style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }}
            aria-hidden="true"
          >
            <MousePointer2 size={17} />
            <span>{cursor.user.name}</span>
          </span>
        ))}
      </motion.section>
    </MotionConfig>
  );
}
