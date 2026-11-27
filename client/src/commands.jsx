import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export default function Commands({ actions, mode, close }) {
  const ref = useRef(null);
  const [query, setQuery] = useState('');
  useEffect(() => {
    ref.current.showModal();
  }, []);
  const options = actions.filter((action) =>
    action.label.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <dialog
      ref={ref}
      className="commands"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      aria-labelledby="commands-title"
    >
      <div className="member-row">
        <h2 id="commands-title">{mode === 'help' ? 'Keyboard shortcuts' : 'Command palette'}</h2>
        <button type="button" onClick={close} aria-label="Close commands">
          <X size={19} />
        </button>
      </div>
      {mode !== 'help' && (
        <input
          aria-label="Search commands"
          type="search"
          placeholder="Find a command"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
        />
      )}
      {options.length ? (
        <ul>
          {options.map((action) => (
            <li key={action.label}>
              <button
                onClick={() => {
                  close();
                  action.run();
                }}
              >
                {action.label}
                {action.keys && <kbd>{action.keys}</kbd>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>No commands match that search.</p>
      )}
    </dialog>
  );
}
