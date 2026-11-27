import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, GripVertical, X } from 'lucide-react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { failureMessage } from './settings';

function ColumnRow({ column, index, count, busy, move }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition } =
    useSortable({ id: column._id, disabled: busy });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="member-row"
    >
      <span>{column.name}</span>
      <div className="button-row">
        <button
          type="button"
          onClick={() => move(index, -1)}
          disabled={busy || index === 0}
          aria-label={`Move ${column.name} left`}
        >
          <ArrowLeft size={16} />
        </button>
        <button
          type="button"
          onClick={() => move(index, 1)}
          disabled={busy || index === count - 1}
          aria-label={`Move ${column.name} right`}
        >
          <ArrowRight size={16} />
        </button>
        <button
          type="button"
          className="grip"
          ref={setActivatorNodeRef}
          disabled={busy}
          {...attributes}
          {...listeners}
          aria-label={`Drag ${column.name} column`}
        >
          <GripVertical size={16} />
        </button>
      </div>
    </li>
  );
}

export default function Columns({ columns, persist, create, close }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ids = columns.map((column) => column._id);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  useEffect(() => {
    ref.current.showModal();
  }, []);
  async function update(action) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  function move(index, offset) {
    return update(() => persist(arrayMove(ids, index, index + offset)));
  }
  function dragEnd({ active, over }) {
    if (!over || active.id === over.id) return;
    return update(() => persist(arrayMove(ids, ids.indexOf(active.id), ids.indexOf(over.id))));
  }
  function add(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    return update(async () => {
      await create(fields);
      form.reset();
    });
  }
  return (
    <dialog
      ref={ref}
      className="commands"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      aria-labelledby="columns-title"
    >
      <div className="member-row">
        <h2 id="columns-title">Board columns</h2>
        <button type="button" onClick={close} aria-label="Close column settings">
          <X size={19} />
        </button>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol>
            {columns.map((column, index) => (
              <ColumnRow
                key={column._id}
                {...{ column, index, busy, move }}
                count={columns.length}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      {columns.length < 24 && (
        <form className="column-form" onSubmit={add}>
          <label>
            Column name
            <input name="name" maxLength={80} required />
          </label>
          <label>
            Status
            <select name="status">
              <option value="todo">Backlog</option>
              <option value="active">In progress</option>
              <option value="done">Done</option>
            </select>
          </label>
          <button disabled={busy}>Add column</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
