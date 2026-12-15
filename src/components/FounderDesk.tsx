import { useState } from 'react';
import type { FounderProject, JournalStoreState, JourneyLogEntry } from '../types';

interface Props {
  store: JournalStoreState;
  refresh: () => Promise<void>;
}

const field = 'w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 text-sm';
const button = 'rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-sm font-medium disabled:opacity-50';

async function write<T>(url: string, method: 'POST' | 'PUT', body: object): Promise<T> {
  const response = await fetch(url, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'No se pudo guardar.');
  return result;
}

export function FounderDesk({ store, refresh }: Props) {
  const [noteId, setNoteId] = useState('');
  const [noteText, setNoteText] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{text:string; error?:boolean} | null>(null);
  const notes = store.journeyLogs.filter((note) => !note.archivedAt && !note.publishedAt);
  const projects = store.founderProjects ?? [];
  const note = notes.find((item) => item.id === noteId);
  const project = projects.find((item) => item.id === projectId);
  const saved = store.founderWorkflows?.find((item) => item.noteId === noteId);
  const dirty = projectId !== (saved?.projectId ?? '') || title !== (saved?.title ?? '') || body !== (saved?.body ?? '');

  function selectNote(id: string) {
    setNoteId(id);
    const workflow = store.founderWorkflows?.find((item) => item.noteId === id);
    setProjectId(workflow?.projectId ?? '');
    setTitle(workflow?.title ?? '');
    setBody(workflow?.body ?? '');
    setFeedback(null);
  }

  async function perform(action: () => Promise<string>) {
    setBusy(true);
    setFeedback(null);
    try {
      const text = await action();
      await refresh();
      setFeedback({text});
    } catch (error) {
      setFeedback({text: error instanceof Error ? error.message : 'No se pudo guardar.', error: true});
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="founder-heading" className="space-y-5">
      <header>
        <p className="text-xs tracking-widest uppercase">Solo tú · No publicado</p>
        <h2 id="founder-heading" className="text-3xl">Escritorio del fundador</h2>
        <p className="text-sm text-[var(--text-secondary)]">Escribe para ti, convierte la idea en una acción y prepara un texto para revisar. Este flujo no publica ni envía contenido a SFI o a un modelo.</p>
      </header>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] p-4">
          <h3 className="text-lg">01 · Nota</h3>
          <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault();
            if (dirty && !window.confirm('Hay cambios sin guardar en el proyecto o borrador actual. ¿Cambiar de nota?')) return;
            void perform(async () => {
              const { entry } = await write<{entry:JourneyLogEntry}>('/api/founder/notes', 'POST', { text:noteText });
              setNoteText('');
              selectNote(entry.id);
              return 'Nota privada guardada.';
            });
          }}>
            <label htmlFor="founder-note-text" className="block text-sm">Nueva nota privada</label>
            <textarea id="founder-note-text" className={field} rows={5} maxLength={2200} required value={noteText} onChange={(event) => setNoteText(event.target.value)} placeholder="¿Qué pasó? ¿Qué quieres recordar?" />
            <button type="submit" className={button} disabled={!noteText.trim()}>Guardar nota privada</button>
          </form>
          <label htmlFor="founder-note-source" className="block text-sm">O retoma una nota privada</label>
          <select id="founder-note-source" className={field} value={noteId} onChange={(event) => {
            if (!dirty || window.confirm('Hay cambios sin guardar. ¿Cambiar de nota?')) selectNote(event.target.value);
          }}>
            <option value="">Seleccionar nota</option>
            {notes.map((item) => <option key={item.id} value={item.id}>{item.date} · {item.rawNote.slice(0, 65)}</option>)}
          </select>
          {note && <p className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-sm">{note.rawNote}</p>}
        </div>
        <div className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] p-4">
          <h3 className="text-lg">02 · Proyecto</h3>
          <label htmlFor="founder-project" className="block text-sm">Asociar a un proyecto</label>
          <select id="founder-project" className={field} disabled={!note} value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">Seleccionar proyecto</option>
            {projects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          {!note && <p className="text-sm">Guarda o elige una nota para continuar.</p>}
          {project?.nextAction && <p className="break-words text-sm"><strong>Siguiente acción:</strong> {project.nextAction}</p>}
          <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault();
            void perform(async () => {
              const { project: created } = await write<{project:FounderProject}>('/api/founder/projects', 'POST', { title:projectName, nextAction });
              setProjectId(created.id);
              setProjectName('');
              setNextAction('');
              return 'Proyecto seleccionado. Guarda el vínculo para asociarlo a la nota.';
            });
          }}>
            <label htmlFor="founder-project-name" className="block text-sm">Nombre del proyecto nuevo</label>
            <input id="founder-project-name" className={field} maxLength={120} required value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="Ej. Crónicas de Manhattan" disabled={!note} />
            <label htmlFor="founder-project-next" className="block text-sm">Siguiente acción (opcional)</label>
            <input id="founder-project-next" className={field} maxLength={280} value={nextAction} onChange={(event) => setNextAction(event.target.value)} disabled={!note} />
            <button type="submit" className={button} disabled={!note || !projectName.trim()}>Crear proyecto</button>
          </form>
          <button type="button" className={button} disabled={!note || !project || Boolean(title.trim() || body.trim())} onClick={() => void perform(async () => {
            await write('/api/founder/workflows/' + encodeURIComponent(noteId), 'PUT', { projectId, title, body });
            return 'Vínculo privado guardado.';
          })}>Guardar vínculo</button>
        </div>
        <div className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] p-4">
          <h3 className="text-lg">03 · Borrador</h3>
          <p className="text-sm">Tu nota no se copia al borrador automáticamente.</p>
          <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault();
            void perform(async () => {
              await write('/api/founder/workflows/' + encodeURIComponent(noteId), 'PUT', { projectId, title, body });
              return 'Borrador privado guardado. No se publicó.';
            });
          }}>
            <button type="button" className={button} disabled={!note || !project || Boolean(title.trim() || body.trim())} onClick={() => {
              if (!project) return;
              setTitle(project.title);
              setBody('Qué quiero contar\n\nQué puedo sostener con hechos\n\nQué sigue');
            }}>Usar esquema editorial</button>
            <label htmlFor="founder-draft-title" className="block text-sm">Título del borrador</label>
            <input id="founder-draft-title" className={field} maxLength={140} disabled={!project} value={title} onChange={(event) => setTitle(event.target.value)} />
            <label htmlFor="founder-draft-body" className="block text-sm">Texto del borrador</label>
            <textarea id="founder-draft-body" className={field} rows={8} maxLength={16000} disabled={!project} value={body} onChange={(event) => setBody(event.target.value)} />
            <button type="submit" className={button} disabled={!note || !project || !dirty}>Guardar borrador privado</button>
          </form>
          {saved && <p className="text-sm">Último guardado: {new Date(saved.updatedAt).toLocaleString('es-MX')}.</p>}
        </div>
      </fieldset>
      {feedback && <p role={feedback.error ? 'alert' : 'status'} className="text-sm">{feedback.text}</p>}
    </section>
  );
}
