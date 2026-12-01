import React from 'react';
import { ArrowRight, GitFork, ListChecks } from 'lucide-react';

const outputNames = { LED: 'LED', Buzzer: 'buzzer', Relay: 'relay' };

function nodeLabel(node) {
  if (!node) return '';
  const config = node.config || {};
  if (node.type === 'condition') return node.metadata?.label || config.expression || 'Check condition';
  if (node.type === 'action') {
    const output = outputNames[config.actuator] || config.actuator || 'output';
    if (config.clearWhenFalse) return `Turn ${output} on during motion and off when motion clears`;
    if (config.actionType === 'digitalWrite' && ['HIGH', 'LOW'].includes(config.targetValue)) {
      return `Set ${output} ${config.targetValue.toLowerCase()}`;
    }
    if (config.actionType === 'blink') return `Toggle ${output} every ${config.interval} ms`;
    return node.metadata?.label || [config.actionType, output].filter(Boolean).join(' ');
  }
  return node.metadata?.label || node.id;
}

export function FirmwarePlan({ intent }) {
  const nodes = intent.actionGraphSnapshot?.nodes || [];
  const graphConditions = nodes.filter(node => node.type === 'condition').map(nodeLabel);
  const compoundConditions = (intent.compoundConditions || []).map(item =>
    typeof item === 'string' ? item : item.label || item.expression
  ).filter(Boolean);
  const sections = [
    ['Sensors', intent.sensors, 'No sensors in this plan.'],
    ['Conditions', [...new Set([...(graphConditions.length ? graphConditions : intent.conditions || []), ...compoundConditions])], 'No sensor condition in this plan.'],
    ['Actions', (intent.projectPlan?.behavior.kind === 'serial-monitor' ? ['Report temperature and humidity over serial'] : [])
      .concat(nodes.filter(node => node.type === 'action' && !node.config?.defaultBehavior).map(nodeLabel))
      .concat(nodes.filter(node => node.type === 'action' && node.config?.defaultBehavior && node.dependencies?.length).map(nodeLabel)), 'No active rules in the generated plan.'],
    ['Outputs', intent.outputs, 'No hardware outputs in this plan.'],
    ['Networking', intent.networking?.length ? intent.networking : intent.features?.filter(feature => /wi.?fi|telegram|mqtt|bluetooth|http|network/i.test(feature)), 'No networking in this plan.'],
    ['Other requested features', intent.features?.filter(feature => !/wi.?fi|telegram|mqtt|bluetooth|http|network/i.test(feature)), 'No additional features in this plan.'],
  ];
  return <section className="wb-card">
    <h2><ListChecks size={19} /> Intent Orchestration Plan</h2>
    <p className="wb-muted">What the generated sketch is planned to do. Changes you type in the code editor aren’t included here.</p>
    <dl className="wb-plan-grid">{sections.map(([label, items, empty]) => <div key={label}>
      <dt>{label}</dt><dd>{items?.length ? <ul>{items.map((item, index) => <li key={index}>{typeof item === 'string' ? item : item.label || item.name || item.id || item.expression || 'Configured item'}</li>)}</ul> : <p>{empty}</p>}</dd>
    </div>)}</dl>
    <OrchestrationFlow intent={intent} />
  </section>;
}

function OrchestrationFlow({ intent }) {
  const graph = intent.actionGraphSnapshot;
  const nodes = new Map((graph?.nodes || []).map(node => [node.id, node]));
  const linked = new Set((graph?.edges || []).flatMap(edge => [edge.from, edge.to]));
  const paths = (graph?.edges || []).map(edge => [nodes.get(edge.from), nodes.get(edge.to)]).filter(path => path.every(Boolean));
  for (const node of nodes.values()) {
    if (!linked.has(node.id) && !node.config?.defaultBehavior) paths.push([node]);
  }
  return <section className="wb-plan-flow">
    <h2><GitFork size={19} /> Orchestration Flow Graph</h2>
    {paths.length ? <ul className="wb-flow">{paths.map((path, index) => <li key={index}>
      {path.map((node, position) => <React.Fragment key={node.id}>
        {position > 0 && <ArrowRight size={18} aria-label="then" />}
        <span><small>{node.type}</small>{nodeLabel(node)}</span>
      </React.Fragment>)}
    </li>)}</ul> : <p className="wb-muted">No active condition-to-action rule is available for this sketch.</p>}
  </section>;
}

export function LedWiringDiagram({ board, pin }) {
  if (!Number.isInteger(pin)) return null;
  const aliases = { 1: 'D0', 2: 'D1', 3: 'D2', 4: 'D3', 5: 'D4', 6: 'D5', 43: 'D6', 44: 'D7', 7: 'D8', 8: 'D9', 9: 'D10' };
  const terminal = board?.id === 'xiao-esp32s3' ? aliases[pin] : null;
  const pinLabel = terminal ? `${terminal} (GPIO ${pin})` : `GPIO ${pin}`;
  return <section className="wb-card">
    <h2>LED wiring diagram</h2>
    <p className="wb-muted">Connect the long leg through the resistor to {pinLabel}, and the short leg to GND. This schematic shows the connections. Use your board’s printed pin labels to locate them.</p>
    <div className="wb-diagram">
      <svg viewBox="0 0 620 235" role="img" aria-label={`ESP32 ${pinLabel} through 330 ohm resistor to LED anode, LED cathode to GND`}>
        <path d="M20 177h198l15-12H35z" fill="#0b282b" />
        <path d="M218 45l15-12v132l-15 12z" fill="#24514e" />
        <rect x="20" y="45" width="198" height="132" rx="10" fill="#183d3c" stroke="#4a827a" />
        <rect x="41" y="69" width="82" height="82" rx="7" fill="#10252c" stroke="#456173" />
        <text x="82" y="115" fill="#e9f5ff" textAnchor="middle">ESP32</text>
        <path d="M218 82h55l7-9 9 18 9-18 9 18 9-18 9 18 8-9h66v80h99v-37" fill="none" stroke="#67e8cb" strokeWidth="3" />
        <path d="M218 143h42v46h276v-64" fill="none" stroke="#a6b7ca" strokeWidth="3" />
        <circle cx="218" cy="82" r="5" fill="#67e8cb" /><circle cx="218" cy="143" r="5" fill="#a6b7ca" />
        <text x="205" y="77" textAnchor="end" fill="#e9f5ff">{pinLabel}</text>
        <text x="205" y="138" textAnchor="end" fill="#e9f5ff">GND</text>
        <text x="305" y="60" textAnchor="middle" fill="#e9f5ff">330 Ω</text>
        <path d="M480 125V95a37 37 0 0 1 74 0v30z" fill="#77373c" stroke="#f79591" strokeWidth="2" />
        <path d="M492 91q5-16 19-19" fill="none" stroke="#fbc4c3" strokeWidth="3" />
        <path d="M478 125h78" stroke="#f79591" strokeWidth="5" />
        <text x="517" y="110" textAnchor="middle" fill="#fff">LED</text>
        <text x="485" y="155" textAnchor="end" fill="#67e8cb">+ Anode</text>
        <text x="548" y="155" fill="#dce7f2">− Cathode</text>
      </svg>
    </div>
  </section>;
}
