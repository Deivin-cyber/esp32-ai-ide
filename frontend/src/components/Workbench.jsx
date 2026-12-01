import React, { useEffect, useState } from 'react';
import { API_BASE } from '../api';
import componentCatalog from '../../../backend/db/components.json';
import boardCatalog from '../../../backend/db/boardProfiles.json';
import WiringDiagram, { gpioLabel } from './WiringDiagram';
import { resolveWiringRows, suggestReplacementPin } from './wiringConnections';

const componentArtwork = Object.fromEntries(Object.entries(
  import.meta.glob('../../../firmware/components/*/component.svg', { eager: true, query: '?url', import: 'default' })
).map(([path, url]) => [path.split('/').at(-2).toLowerCase(), url]));
import { Activity, ArrowRight, Cable, CheckCircle2, CircuitBoard, Code2, Cpu, Download, Layers3, Lightbulb, Play, Usb, Wrench } from 'lucide-react';
import BoardProfileSelector from './BoardProfileSelector';
import ESP32BoardVisualization from './visualization/ESP32BoardVisualization';
import { FirmwarePlan } from './ProjectPlan';
import './Workbench.css';

const steps = [
  ['prompt', 'Project', Layers3],
  ['wiring', 'Wiring', Cable],
  ['editor', 'Code', Code2],
  ['debug', 'Test & Debug', Activity],
];

export function getConnections(wiring, intent) {
  const rows = Array.isArray(wiring) ? wiring : wiring?.wiringPlan || wiring?.plan || [];
  const selected = new Set([...(intent?.projectPlan?.componentIds || []), ...(intent?.resolvedModules || [])]);
  for (const row of rows) {
    const definition = componentCatalog.components.find(item => item.name === row.component);
    selected.delete(row.componentId || definition?.id);
  }
  return [...rows, ...Array.from(selected, componentId => {
    const definition = componentCatalog.components.find(item => item.id === componentId);
    const allocation = intent?.gpioAllocations?.[componentId];
    return { componentId, component: definition?.name || componentId, esp32Pin: allocation?.pin, allocated: allocation?.pin != null };
  })];
}

function Connections({ rows, conflicts, compact }) {
  if (!rows.length) return <p className="wb-muted">Connections will appear when the project has a wiring plan.</p>;
  return (
    <div className="wb-table-wrap">
      <table className="wb-table">
        <thead><tr><th>Component</th><th>Component pin</th><th>Board pin</th>{!compact && <th>Notes</th>}</tr></thead>
        <tbody>{rows.map((row, index) => {
          const pin = String(row.esp32Pin).replace(/^GPIO\s*/i, '');
          const issues = conflicts.filter(issue =>
            String(issue.pin ?? '').replace(/^GPIO\s*/i, '') === pin
          );
          return <tr key={index}>
            <td>{row.modelName || row.component}</td><td>{row.pin}</td><td><strong className="wb-pin">{gpioLabel(row.esp32Pin)}</strong>
              {row.issue && <div className="wb-row-issue">Unresolved</div>}
              {issues.map((issue, i) => <div className="wb-row-issue" key={i}>{issue.message || issue.type}</div>)}</td>
            {!compact && <td>{row.description}</td>}
          </tr>;
        })}</tbody>
      </table>
    </div>
  );
}

export function Workbench({ tab, navigate, board, boardId, workspace, title, busy, profile, children }) {
  return <div className="wb">
    <header className="wb-header">
      <div className="wb-brand"><span className="wb-logo"><Cpu size={22} /></span><div><strong>ESP32 Workbench</strong><small>Microcontroller project studio</small></div></div>
      <div className="wb-context"><CircuitBoard size={17} /><div><strong>{board?.name || boardId}</strong><small title={workspace || undefined}>{title || 'New project'}{busy ? ' · Updating…' : ''}</small></div>{profile}</div>
    </header>
    <div className="wb-layout">
      <aside className="wb-sidebar">
        <nav aria-label="Project workflow">
          {steps.map(([id, label, Icon]) => <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={18} /><span>{label}</span></button>)}
        </nav>
      </aside>
      <main className="wb-main">{children}</main>
    </div>
  </div>;
}

export function Stage({ title, description, actions, children }) {
  return <section className="wb-stage">
    <div className="wb-heading"><div><h1>{title}</h1><p>{description}</p></div>{actions && <div className="wb-actions">{actions}</div>}</div>
    {children}
  </section>;
}

function catalogPinName(name) {
  return componentCatalog.components.find(component => component.name === name)?.id || name;
}

export function ProjectStage({ workspace, submit, busy, boardId, workspaceBoardId, selectBoard, rows, intent, conflicts, blocker, error, recipeChoices, messages, pinEdit }) {
  const [prompt, setPrompt] = useState(pinEdit ? 'Move ' + (catalogPinName(pinEdit.component)) + ' to GPIO ' + (pinEdit.replacement ?? '') : '');
  const [selected, setSelected] = useState([]);
  const [catalog, setCatalog] = useState(componentCatalog.components);
  const [requestStatus, setRequestStatus] = useState('');
  const [requestPending, setRequestPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(API_BASE + '/components', { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(parts => { if (Array.isArray(parts)) setCatalog(parts); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const changingBoard = Boolean(workspace && boardId !== workspaceBoardId);
  const latestReply = messages.at(-1)?.role === 'assistant' ? messages.at(-1).content : '';
  const parts = [...new Set([...rows.map(row => row.component), ...(intent?.sensors || []), ...(intent?.outputs || [])])];
  const example = workspace ? 'Move LED to pin 5' : 'Blink an LED on GPIO 4 every 500 ms.';
  const generate = async recipeId => {
    const componentNames = catalog.filter(component => selected.includes(component.id)).map(component => component.name);
    const request = prompt.trim() || (changingBoard ? messages.find(message => message.role === 'user')?.content : '') ||
      (componentNames.length ? 'Use ' + componentNames.join(', ') + '.' : '');
    if (!request || busy) return;
    if (await submit(request, { mode: workspace && !changingBoard ? 'update' : 'create', componentIds: selected, recipeId })) {
      setPrompt('');
      setSelected([]);
    }
  };

  const requestComponent = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setRequestPending(true);
    setRequestStatus('');
    try {
      const response = await fetch(API_BASE + '/component-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: data.get('name'), reason: data.get('reason') }),
      });
      if (!response.ok) throw new Error('Could not submit the request. Try again.');
      form.reset();
      setRequestStatus('Component request saved for developer review.');
    } catch {
      setRequestStatus('Could not submit the request. Try again.');
    } finally {
      setRequestPending(false);
    }
  };

  return <Stage title="Project" description="Choose your board and describe what you want it to do.">
    <div className="wb-project-grid">
      <div className="wb-project-left">
      <form className="wb-card wb-form" onSubmit={event => { event.preventDefault(); generate(); }}>
        <h2>{workspace ? 'Refine your project' : 'Describe your project'}</h2>
        <BoardProfileSelector value={boardId} onChange={selectBoard} disabled={busy} />
        {changingBoard && <p className="wb-muted">Generate for the selected board to start a separate workspace. Leave the prompt blank to use your original request.</p>}
        <label htmlFor="project-prompt">{workspace ? 'What would you like to change?' : 'What do you want to build?'}</label>
        <textarea ref={element => { if (pinEdit && element && !element.dataset.pinFocused) { element.dataset.pinFocused = 'true'; element.focus(); element.setSelectionRange(element.value.length, element.value.length); } }} id="project-prompt" rows={3} value={prompt} onChange={event => setPrompt(event.target.value)} disabled={busy} placeholder={example} />
        <div className="wb-actions"><button type="submit" className="wb-primary" disabled={busy || (!prompt.trim() && !changingBoard && !selected.length)}>{busy ? 'Working…' : changingBoard ? 'Generate for selected board' : workspace ? 'Apply follow-up' : 'Generate project'}<ArrowRight size={16} /></button>
          <button className="wb-secondary" type="button" onClick={() => setPrompt(example)} disabled={busy}>Use LED example</button></div>
        {busy && <p role="status" className="wb-muted">Generating firmware and checking pin assignments…</p>}
        {error && <p role="alert" className="wb-alert">{error}</p>}
        {recipeChoices?.length > 0 && <div className="wb-actions">{recipeChoices.map(recipe => <button type="button" disabled={busy} className="wb-secondary" key={recipe.id} onClick={() => generate(recipe.id)}>{recipe.name}</button>)}</div>}
        {latestReply && !error && <p className="wb-muted" role="status">{latestReply}</p>}
        {messages.length > 2 && <details><summary>Project conversation</summary><ul>{messages.map((message, i) => <li key={i}>{message.content}</li>)}</ul></details>}
      </form>
      <section className="wb-card"><h2><Lightbulb size={19} /> Parts list</h2>
        {parts.length ? <ul className="wb-parts">{parts.map(part => <li key={part}>{part}</li>)}{parts.includes('Standard LED') && <li>330 Ω resistor and jumper wires</li>}</ul> : <p className="wb-muted">Generate a project to see the components you’ll need.</p>}
        {blocker && <p role="alert" className="wb-alert">{blocker}</p>}
        {conflicts.map((issue, i) => <p key={i} className="wb-alert">{issue.message || issue.type}</p>)}
        {intent && !blocker && !conflicts.length && <p className="wb-ok"><CheckCircle2 size={16} /> No planning blockers detected</p>}
      </section>
      </div>
      <section className="wb-card">
        <h2>Available components</h2>
        <p className="wb-muted">Select parts to include, or describe them in the prompt.</p>
        {!catalog.length ? <p>No components available.</p> : <div className="wb-catalog-list">{catalog.map(component => <label key={component.id}>
            <input type="checkbox" checked={selected.includes(component.id)} disabled={busy} onChange={event => {
              const checked = event.target.checked;
              setSelected(previous => checked ? [...previous, component.id] : previous.filter(id => id !== component.id));
            }} />
            {componentArtwork[component.id.toLowerCase()] && (
              <span className="wb-component-art" data-part={component.id.toLowerCase()}>
                <img src={componentArtwork[component.id.toLowerCase()]} alt="" loading="lazy" />
              </span>
            )}
            <span>{component.name}<small>{component.type === 'input' ? 'Sensor' : component.type === 'output' ? 'Output' : component.type}</small></span>
          </label>)}</div>}
        <details className="mt-4">
          <summary className="cursor-pointer">Request a component</summary>
          <form className="wb-form mt-3" onSubmit={requestComponent}>
            <label htmlFor="requested-part">Part name</label>
            <input className="rounded bg-slate-900 p-2" id="requested-part" name="name" required maxLength={120} />
            <label htmlFor="request-reason">Why do you need it?</label>
            <textarea id="request-reason" name="reason" required maxLength={1000} rows={2} />
            <button className="wb-secondary" disabled={requestPending}>Send request</button>
            {requestStatus && <p role="status" className="wb-muted">{requestStatus}</p>}
          </form>
        </details>
      </section>
    </div>
  </Stage>;
}

export function WiringStage({ rows, conflicts, board, boardId, diagnostics, allocations, intent, navigate, editPins }) {
  const pins = Object.fromEntries(Object.entries(allocations).filter(([, a]) => Number.isInteger(a?.pin)).map(([id, a]) => [a.pin, { ...a, component: a.componentId || id }]));
  const diagramBoard = boardCatalog.profiles.find(profile => profile.id === (board?.id || boardId)) || board;
  const boardConflicts = diagramBoard?.onboard ? conflicts.filter(issue =>
    issue.type !== 'onboard_peripheral_collision' ||
    Object.values(diagramBoard.onboard).some(peripheral => String(peripheral.pin) === String(issue.pin).replace(/^GPIO\s*/i, ''))
  ) : conflicts;
  const replacement = diagramBoard ? suggestReplacementPin(diagramBoard, allocations, rows.filter(row => row.allocated !== false).map(row => Number(row.esp32Pin))) : undefined;
  const connections = diagramBoard ? resolveWiringRows(rows, diagramBoard, componentCatalog.components) : rows;
  return <Stage title="Wiring" description="Disconnect USB power before making or moving a connection." actions={<button className="wb-secondary" onClick={() => navigate('editor')}>Open code <ArrowRight size={16} /></button>}>
    <WiringDiagram board={diagramBoard} rows={connections} components={componentCatalog.components} replacement={replacement} editPins={editPins} />
    <div className="wb-wiring-overview">
      <section className="wb-card"><h2><Cable size={19} /> Pin-to-pin connections</h2><Connections rows={connections} conflicts={boardConflicts} /></section>
    </div>
    {intent && <details className="wb-card wb-pin-details">
      <summary>Board GPIO map</summary>
      <ESP32BoardVisualization boardProfile={board || undefined} boardDiagnostics={diagnostics || undefined} gpioAllocations={pins} intentPlan={intent} />
    </details>}
  </Stage>;
}

export function CodeStage({ editor, compile, compileDisabled, compiling, code, generated, error, logs, navigate, intent }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'main.ino';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <Stage title="Code" description="Edit the Arduino sketch, then compile it for the selected board." actions={<>
    <button className="wb-secondary" disabled={!generated} onClick={download}><Download size={16} /> Download sketch</button>
    <button className="wb-primary" disabled={compileDisabled} onClick={compile}><Play size={16} />{compiling ? 'Compiling…' : 'Compile'}</button>
  </>}>
    {error && <div className="wb-alert" role="alert"><strong>First compiler issue</strong><div>{error}</div></div>}
    <div className="wb-code-layout">
    {generated ? <div className="wb-editor"><div className="wb-file"><Code2 size={16} /> main.ino</div><div className="wb-editor-body">{editor}</div></div> : <div className="wb-card"><p>Generate a project to open its sketch.</p><button className="wb-secondary" onClick={() => navigate('prompt')}>Go to Project</button></div>}
    {intent && <FirmwarePlan intent={intent} />}
    </div>
    {logs && <details className="wb-card wb-logs"><summary>View Log</summary><pre tabIndex={0} aria-label="Build log">{logs}</pre></details>}
  </Stage>;
}

const debugChoices = ['Won’t compile', 'Won’t upload', 'LED doesn’t blink'];

export function DebugStage({ build, upload, hardware, setHardware, ledPin, error, flashError, logs, flash, compileReady }) {
  const [choice, setChoice] = useState('');
  const missingCli = /not recognized|ENOENT|not found.*arduino|arduino.*not found/i.test(error || '');
  const next = {
    [debugChoices[0]]: missingCli ? 'Run arduino-cli version in the backend terminal to check whether Arduino CLI is available.' : error ? `Open Code and check the first compiler issue: ${error}` : 'Open Code and click Compile to capture the first compiler error.',
    [debugChoices[1]]: !compileReady ? 'Open Code and compile this revision before trying to upload.' : /busy|denied|access/i.test(flashError || '') ? 'Close other serial monitors using this COM port, then retry the upload.' : 'Unplug and reconnect the ESP32-S3, then check which COM port appears before uploading.',
    [debugChoices[2]]: ledPin == null ? 'Open Wiring and find the LED’s assigned GPIO before checking the breadboard.' : `With USB power disconnected, check that the LED’s long leg connects through the 330 Ω resistor to GPIO ${ledPin}.`,
  };
  return <Stage title="Test & Debug" description="Check the build, upload, and physical result independently.">
    <div className="wb-status-grid">
      {[['Compilation', build, Code2], ['Upload', upload, Usb], ['Hardware behavior', hardware, Lightbulb]].map(([label, value, Icon]) => <section className="wb-card" key={label}><h2><Icon size={18} />{label}</h2><p className="wb-muted">{value}</p></section>)}
    </div>
    <section className="wb-card"><div className="wb-card-heading"><h2><Usb size={19} /> Upload to board</h2>{flash}</div>{flashError && <p role="alert" className="wb-alert">{flashError}</p>}</section>
    <section className="wb-card"><h2><Wrench size={19} /> What happened?</h2><div className="wb-actions">
      {debugChoices.map(label => <button key={label} aria-pressed={choice === label} className={choice === label ? 'wb-primary' : 'wb-secondary'} onClick={() => { setChoice(label); if (label === debugChoices[2]) setHardware('Student reported: LED does not blink'); }}>{label}</button>)}
      <button className="wb-secondary" onClick={() => { setChoice(''); setHardware('Student reported: LED blinks'); }}>LED blinks</button></div>
      {choice && <div className="wb-next" role="status"><strong>Next check</strong><p>{next[choice]}</p></div>}
    </section>
    {logs && <details className="wb-card wb-logs"><summary>Full logs</summary><pre>{logs}</pre></details>}
  </Stage>;
}
