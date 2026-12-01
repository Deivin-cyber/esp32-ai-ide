import React, { useRef, useState } from 'react';
import esp32s3Artwork from '../../../firmware/microcontoller/esp32s3.svg?url';

import resistorArtwork from '../../../firmware/passive components/resistor.svg?url';

const artwork = Object.fromEntries(Object.entries(
  import.meta.glob('../../../firmware/components/*/{wiring,wiring }.svg', { eager: true, query: '?url', import: 'default' })
).map(([path, url]) => [path.split('/').at(-2).toLowerCase(), url]));

const boardX = 435;
const boardWidth = 330;
const boardArtwork = { 'esp32-s3-devkit': esp32s3Artwork };
const rowHeight = 270;

export const gpioLabel = pin => /^\d+$/.test(String(pin)) ? 'GPIO ' + pin : pin || 'Unassigned';

function partTransform(centerX, top, wiring) {
  const scale = wiring.scale ?? .19;
  const rotation = wiring.rotation ?? 0;
  const flip = wiring.flip ? -1 : 1;
  const angle = rotation * Math.PI / 180;
  const centerY = top + 50;
  return {
    svg: 'translate(' + centerX + ' ' + centerY + ') rotate(' + rotation + ') scale(' + scale * flip + ' ' + scale + ') translate(-516 -288)',
    point([anchorX, anchorY]) {
      const x = (anchorX - 516) * scale * flip;
      const y = (anchorY - 288) * scale;
      return { x: centerX + x * Math.cos(angle) - y * Math.sin(angle), y: centerY + x * Math.sin(angle) + y * Math.cos(angle) };
    },
  };
}

// Dimensions and lead centers measured in the resistor SVG's viewBox.
const resistorSize = [717.75, 401.25];
const resistorLeads = [55.2, 662.8];
const resistorY = 200;

function resistor(start, end, y, label) {
  const scale = (end - start) / (resistorLeads[1] - resistorLeads[0]);
  return <g>
    <image href={resistorArtwork} width={resistorSize[0]} height={resistorSize[1]}
      transform={`translate(${start} ${y}) scale(${scale} ${Math.abs(scale)}) translate(${-resistorLeads[0]} ${-resistorY})`} />
    <text x={(start + end) / 2} y={y - 9} textAnchor="middle" className="wb-diagram-pin">{label}</text>
  </g>;
}

const bridgeRadius = 4;
const bendClearance = bridgeRadius + 4;
const bridgeSpacing = 2 * bridgeRadius + 4;

function routeWires(routes) {
  let violations = 0;
  const bridgeCenters = new Map();
  const horizontal = routes.flatMap(({ points, net }) => points.slice(1).flatMap(([x, y], index) => {
    const [previousX, previousY] = points[index];
    return y === previousY && x !== previousX ? [{ y, left: Math.min(x, previousX), right: Math.max(x, previousX), net }] : [];
  }));

  const paths = routes.map(({ points, net, style }, index) => {
    const [first, ...rest] = points;
    let path = `M ${first.join(' ')}`;
    const bridges = [];
    rest.forEach(([x, y], segment) => {
      const [previousX, previousY] = points[segment];
      if (x === previousX && y !== previousY) {
        const direction = Math.sign(y - previousY);
        const crossings = new Map();
        for (const line of horizontal) {
          if (line.net === net || x < line.left || x > line.right ||
            line.y < Math.min(y, previousY) || line.y > Math.max(y, previousY)) continue;
          const clear = Math.min(x - line.left, line.right - x,
            Math.abs(line.y - y), Math.abs(line.y - previousY)) >= bendClearance;
          crossings.set(line.y, clear && (crossings.get(line.y) ?? true));
        }
        const ordered = [...crossings.keys()].sort((a, b) => direction * (a - b));
        ordered.forEach((crossing, i) => {
          const neighbors = bridgeCenters.get(crossing) || [];
          const clear = crossings.get(crossing) &&
            Math.abs(crossing - (ordered[i - 1] ?? Infinity)) >= bridgeSpacing &&
            Math.abs(crossing - (ordered[i + 1] ?? Infinity)) >= bridgeSpacing &&
            neighbors.every(neighbor => Math.abs(x - neighbor) >= bridgeSpacing);
          if (!clear) {
            violations++;
            return;
          }
          bridgeCenters.set(crossing, [...neighbors, x]);
          const radius = bridgeRadius;
          const from = crossing - direction * radius;
          const to = crossing + direction * radius;
          path += ` V ${from} M ${x} ${to}`;
          bridges.push(`M ${x} ${from} Q ${x + 2 * radius} ${crossing} ${x} ${to}`);
        });
      }
      path += ` L ${x} ${y}`;
    });
    return { index, path, bridges, style, label: routes[index].label };
  });
  return { paths, violations };
}

const box = (x, y, right, bottom) => ({ x, y, right, bottom });
const overlap = (a, b) => a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
const textBox = (text, x, y) => box(x - text.length * 3.8 - 3, y - 12, x + text.length * 3.8 + 3, y + 4);
const wireBox = ([a, b], gap) => box(Math.min(a[0], b[0]) - gap, Math.min(a[1], b[1]) - gap,
  Math.max(a[0], b[0]) + gap, Math.max(a[1], b[1]) + gap);

function positionLabels(routes, obstacles, localWires) {
  const segments = points => points.slice(1).map((point, index) => [points[index], point]);
  const occupied = [...obstacles, ...localWires.map(segment => wireBox(segment, 5)),
    ...routes.flatMap(route => segments(route.points).map(segment => wireBox(segment, 6)))];
  const labels = [];
  let missing = 0;
  for (const route of routes.filter(route => route.pinLabel)) {
    const { pinLabel } = route;
    const candidates = [...segments(route.lead), ...segments(route.points)];
    let placement;
    for (const [[ax, ay], [bx, by]] of candidates) {
      const length = Math.abs(bx - ax) + Math.abs(by - ay);
      const horizontal = ay === by;
      if (!horizontal && ax !== bx) continue;
      const inset = horizontal ? pinLabel.length * 3.8 + 10 : 18;
      for (let step = inset; step <= length - inset && !placement; step += 5) {
        const fraction = step / length;
        for (const side of [-1, 1]) {
          const x = ax + (bx - ax) * fraction + (horizontal ? 0 : side * (pinLabel.length * 3.8 + 11));
          const y = ay + (by - ay) * fraction + (horizontal ? (side < 0 ? -11 : 20) : 4);
          const bounds = textBox(pinLabel, x, y);
          if (occupied.some(other => overlap(bounds, other))) continue;
          placement = { x, y, text: pinLabel, bounds };
          break;
        }
      }
      if (placement) break;
    }
    if (placement) {
      labels.push(placement);
      occupied.push(placement.bounds);
    } else {
      missing++;
    }
  }
  return { labels, missing };
}

function Circuit({ board, rows, components, zoom = 1 }) {
  const instanceKey = row => row.instanceId ?? row.componentId ?? row.component;
  const instances = new Map(rows.map(row => [instanceKey(row), row]));
  const { diagramHeaders, diagramArtwork } = board;
  const boardImage = diagramHeaders && diagramArtwork && boardArtwork[board.id];
  const scale = boardImage ? boardWidth / diagramArtwork.viewBox[0] : 1;
  const boardHeight = boardImage ? diagramArtwork.viewBox[1] * scale : Math.max(313, 76 + rows.length * 22);
  const boardY = Math.max(28, Math.ceil(instances.size / 2) * 30);
  const parts = Array.from(instances, ([key, row]) => {
    const definition = components.find(component => component.id === row.componentId || component.name === row.component);
    return { key, definition, wiring: definition?.wiring || {}, rows: rows.filter(item => instanceKey(item) === key) };
  });
  const slots = Math.ceil(parts.length / 2) * 2;
  const wired = rows.filter(row => row.allocated !== false && row.anchor && row.esp32Pin != null);
  const bypassStart = Math.max(boardY + boardHeight + 8, 30 + Math.ceil(instances.size / 2) * rowHeight);
  const schematicPins = [...new Set(wired.filter(row => !row.external).map(row => row.esp32Pin))];
  const terminals = new Map();
  const groundHeaders = [];

  if (boardImage) {
    for (const side of ['left', 'right']) {
      const header = diagramArtwork.headerAnchors[side];
      diagramHeaders[side].forEach((pin, index) => {
        if (pin == null) return;
        const terminal = {
          x: boardX + (typeof pin === 'number' ? header.labelEdgeX : header.railLabelEdgeX) * scale,
          y: boardY + (diagramArtwork.firstRowY + index * diagramArtwork.rowPitch) * scale,
          right: side === 'right',
        };
        if (pin === 'GND') groundHeaders.push(terminal);
        if (!terminals.has(String(pin))) terminals.set(String(pin), terminal);
      });
    }
  } else {
    schematicPins.forEach((pin, index) => {
      const right = index % 2 !== 0;
      terminals.set(String(pin), { x: right ? 720 : 480, y: boardY + 68 + Math.floor(index / 2) * 22, right });
    });
  }

  function layout(assignment, original = false, shift = 0, pitch = 12, reverse = false, offsets = [], above = false) {
    const destinations = new Map();
    const headerUsers = new Map();
    parts.forEach((part, index) => {
      const slot = assignment[index];
      const right = slot % 2 !== 0;
      const preferredY = 30 + Math.floor(slot / 2) * rowHeight + (offsets[index]?.y || 0) + 185;
      for (const row of part.rows) {
        if (!wired.includes(row) || row.external) continue;
        const nearbyGround = !original && row.esp32Pin === 'GND' && groundHeaders
          .filter(header => header.right === right)
          .sort((a, b) => Math.abs(a.y - preferredY) - Math.abs(b.y - preferredY))[0];
        const terminal = nearbyGround || terminals.get(String(row.esp32Pin));
        destinations.set(row, terminal);
        headerUsers.set(terminal, (headerUsers.get(terminal) || 0) + 1);
      }
    });
    const routes = [];
    const obstacles = [boardImage ? box(boardX, boardY, boardX + boardWidth, boardY + boardHeight)
      : box(480, boardY + 12, 720, boardY + Math.max(119, 88 + Math.ceil(terminals.size / 2) * 22))];
    const localWires = [];
    const junctions = [];
    const artworkAndLabels = parts.map((part, index) => {
      const { key, definition, wiring } = part;
      const slot = assignment[index];
      const right = slot % 2 !== 0;
      const top = 30 + Math.floor(slot / 2) * rowHeight + (offsets[index]?.y || 0);
      const direction = right ? -1 : 1;
      const center = (right ? 1005 : 195) + direction * (offsets[index]?.x || 0);
      const transform = partTransform(center, top, wiring);
      const ports = part.rows.filter(row => row.anchor).map(row => ({ row, pin: transform.point(row.anchor) }))
        .sort((a, b) => a.pin.x - b.pin.x);
      const image = !wiring.schematic && artwork[definition?.id.toLowerCase()];
      const hasDrawing = image || wiring.schematic;
      const fanY = Math.max(top + 112, ...ports.map(port => port.pin.y + 14));
      const fan = ports.map(({row, pin}, index) => ({
        row, pin,
        x: center + (index - (ports.length - 1) / 2) * 54,
        y: fanY + 54 + (right ? index : ports.length - index - 1) * 25 + shift,
      }));
      const pullUp = wiring.pullUp;
      const [data, power] = pullUp ? [pullUp.from, pullUp.to].map(id =>
        fan.find(port => port.row.pinId === id && port.row.allocated && terminals.has(String(port.row.esp32Pin)))) : [];
      const pullUpY = fanY + 34;
      if (hasDrawing) {
        const corners = [[0, 0], [1032, 0], [0, 576], [1032, 576]].map(transform.point);
        obstacles.push(box(Math.min(...corners.map(p => p.x)), Math.min(...corners.map(p => p.y)),
          Math.max(...corners.map(p => p.x)), Math.max(...corners.map(p => p.y))));
      }
      if (image && data && power) obstacles.push(textBox(pullUp.resistor, (data.x + power.x) / 2, pullUpY - 9));
      return <g key={key} data-component-instance={key}>
        {!hasDrawing && <text x={center} y={top + 90} textAnchor="middle" className="wb-diagram-warning">No artwork for this part</text>}
        {image && <image href={image} width="1032" height="576" transform={transform.svg} />}
        {wiring.schematic && <g transform={transform.svg}>
          <path d="M 367 479 V 263 H 665 V 479 H 635 V 451 H 397 V 479 Z"
            fill="#e7e0d3" stroke="#52606c" strokeWidth="7" />
          {wiring.pins.map(pin => <g key={pin.id}>
            <rect x={pin.anchor[0] - 20} y="365" width="40" height="68" rx="6" fill="#384652" />
            <text x={pin.anchor[0]} y="337" textAnchor="middle" fontSize="53" fill="#20262b">{pin.number}</text>
            <path d={`M ${pin.anchor[0]} 429 V ${pin.anchor[1]}`} stroke="#717e88" strokeWidth="14" />
          </g>)}
        </g>}
        {hasDrawing && fan.map(({row, pin, x, y}) => {
          const end = row.external ? { x: x + direction * 140, y, right } : destinations.get(row);
          const lane = wired.indexOf(row);
          const connects = lane >= 0 && end;
          const laneIndex = reverse ? wired.length - lane : lane + 1;
          const offset = laneIndex * Math.min(pitch, 120 / Math.max(wired.length, 1));
          const routeX = row.external ? end.x : right ? 766 + offset : 434 - offset;
          const targetX = end?.right ? 766 + offset : 434 - offset;
          const bypassY = above && laneIndex * 14 < boardY - 8 ? laneIndex * 14 : bypassStart + laneIndex * 16 + shift;
          const shared = end && headerUsers.get(end) > 1;
          const joinX = end?.right ? 766 : 434;
          const entryY = shared ? end.y + laneIndex * 14 + shift + 0.25 : end?.y;
          const style = row.esp32Pin === 'GND' ? 'wb-wire-ground' : ['3V3', '5V'].includes(row.esp32Pin) ? 'wb-wire-power' : 'wb-wire-signal';
          const start = x + direction * 16;
          const stop = start + direction * 75;
          const pinLabel = row.pinId === 'A' || row.pinId === 'K' ? row.pin : row.pinId;
          if (connects) {
            const points = [[row.resistor ? stop : x, y], [routeX, y]];
            if (end.right !== right) points.push([routeX, bypassY], [targetX, bypassY]);
            points.push([targetX, entryY], [shared ? joinX : end.x, entryY]);
            if (row.external) points.splice(2);
            else if (shared) junctions.push({ x: joinX, y: entryY, end, style, net: String(row.esp32Pin) });
            const lead = [[pin.x, pin.y], [pin.x, pin.y + 4], [x, fanY], [x, y]];
            localWires.push(...lead.slice(1).map((point, index) => [lead[index], point]));
            if (row.resistor) obstacles.push(box(Math.min(start, stop) - 4, y - 24, Math.max(start, stop) + 4, y + 8));
            routes.push({ points, lead, pinLabel, style, net: String(row.esp32Pin), label: gpioLabel(row.esp32Pin) });
          } else {
            obstacles.push(textBox(pinLabel, pin.x, pin.y + 13));
          }
          return <g key={row.pinId}>
            {connects ? <>
              <path d={`M ${pin.x} ${pin.y} V ${pin.y + 4} L ${x} ${fanY} V ${y}`} className={style} />
              {row.resistor && <>
                <path d={`M ${x} ${y} H ${start}`} className={style} />
                {resistor(start, stop, y, row.resistor)}
              </>}
              {row.external && <rect x={end.x - 3} y={end.y - 3} width="6" height="6" className="wb-diagram-node" />}
            </> : null}
            {!connects && <text x={pin.x} y={pin.y + 13} textAnchor="middle" className="wb-diagram-wire-label">{pinLabel}</text>}
          </g>;
        })}
        {image && data && power && <g>
          {resistor(Math.min(power.x, data.x), Math.max(power.x, data.x), pullUpY, pullUp.resistor)}
          <circle cx={data.x} cy={pullUpY} r="3" className="wb-wire-junction" />
          <circle cx={power.x} cy={pullUpY} r="3" className="wb-wire-junction" />
        </g>}
      </g>;
    });
  for (const junction of junctions) {
    if (junctions.some(other => other.end === junction.end && other.y > junction.y)) continue;
    const { x, y, end, style, net } = junction;
    routes.push({ points: [[x, y], [x, end.y], [end.x, end.y]], style, net });
  }
    const { paths, violations } = routeWires(routes);
    const length = routes.reduce((total, { points }) => total + points.slice(1).reduce((distance, [x, y], index) =>
      distance + Math.abs(x - points[index][0]) + Math.abs(y - points[index][1]), 0), 0);
    const bends = routes.reduce((total, { points }) => total + points.slice(1, -1).filter(([x, y], index) => {
      const [ax, ay] = points[index];
      const [bx, by] = points[index + 2];
      return (x !== ax && y !== by) || (y !== ay && x !== bx);
    }).length, 0);
    const { labels, missing } = positionLabels(routes, obstacles, localWires);
    const bounds = [...obstacles, ...labels.map(label => label.bounds), ...localWires.map(segment => wireBox(segment, 6)),
      ...routes.flatMap(route => route.points.map(point => wireBox([point, point], 9)))];
    return { paths, junctions, artworkAndLabels, labels, bounds, missing, score: [violations, paths.reduce((total, path) => total + path.bridges.length, 0), length, bends] };
  }

  const initial = parts.map((_, index) => index);
  const baseline = layout(initial, true);
  let best = layout(initial);
  let bestAssignment = initial;
  let bestOptions = [0, 12, false, [], false];
  const consider = (assignment, options) => {
    const candidate = layout(assignment, false, ...options);
    const candidatePriority = [candidate.score[0], candidate.missing, ...candidate.score.slice(1)];
    const bestPriority = [best.score[0], best.missing, ...best.score.slice(1)];
    const priority = candidatePriority.findIndex((value, index) => value !== bestPriority[index]);
    if (priority < 0 || candidatePriority[priority] >= bestPriority[priority]) return false;
    best = candidate;
    bestAssignment = assignment;
    bestOptions = options;
    return true;
  };
  const compare = assignment => {
    let improved = false;
    for (const shift of [0, 3, 6, 9, 12, 15, 18, 21, 24]) {
      for (const pitch of [12, 14, 16, 18, 20]) {
        for (const reverse of [false, true]) {
          for (const above of [false, true]) {
            if (consider(assignment, [shift, pitch, reverse, [], above])) improved = true;
          }
        }
      }
    }
    return improved;
  };
  if (parts.length <= 4) {
    const search = assignment => {
      if (assignment.length === parts.length) {
        compare(assignment);
        return;
      }
      for (let slot = 0; slot < slots; slot++) {
        if (!assignment.includes(slot)) search([...assignment, slot]);
      }
    };
    search([]);
  } else {
    // Start with the pin order as an alternative to the input component order.
    const anchorOrder = parts.map((part, index) => {
      const anchors = part.rows.filter(row => wired.includes(row)).map(row => terminals.get(String(row.esp32Pin))).filter(Boolean);
      const left = anchors.filter(anchor => !anchor.right).length;
      return { index, side: anchors.length > 0 && left * 2 < anchors.length ? 1 : 0,
        y: anchors.reduce((sum, anchor) => sum + anchor.y, 0) / (anchors.length || 1) };
    }).sort((a, b) => a.y - b.y);
    const seed = [];
    const free = Array.from({length: slots}, (_, index) => index);
    for (const { index, side } of anchorOrder) {
      const preferred = free.findIndex(slot => slot % 2 === side);
      seed[index] = free.splice(Math.max(0, preferred), 1)[0];
    }
    compare(seed);
    let assignment = bestAssignment;
    for (let pass = 0; pass < 2; pass++) {
      for (let a = 0; a < parts.length; a++) {
        for (let b = a + 1; b < slots; b++) {
          const candidate = [...assignment];
          candidate[a] = assignment[b] ?? b;
          if (b < parts.length) candidate[b] = assignment[a];
          if (new Set(candidate).size === parts.length && compare(candidate)) assignment = candidate;
        }
      }
    }
  }
  for (let index = 0; index < parts.length; index++) {
    const [shift, pitch, reverse, offsets, above] = bestOptions;
    for (const x of [0, 10, 20, 30, 40, 50, 60]) {
      for (const y of [-24, -12, 0, 12, 24]) {
        const candidateOffsets = [...offsets];
        candidateOffsets[index] = { x, y };
        consider(bestAssignment, [shift, pitch, reverse, candidateOffsets, above]);
      }
    }
  }
  const { paths, junctions, artworkAndLabels, labels, bounds } = best;
  const left = Math.floor(Math.min(...bounds.map(item => item.x))) - 14;
  const top = Math.floor(Math.min(...bounds.map(item => item.y))) - 14;
  const fitWidth = Math.ceil(Math.max(...bounds.map(item => item.right))) + 14 - left;
  const fitHeight = Math.ceil(Math.max(...bounds.map(item => item.bottom))) + 14 - top + (best.score[0] || best.missing ? 24 : 0);
  return <svg data-route-score={best.score.join(',')} data-original-route-score={baseline.score.join(',')}
    data-unplaced-labels={best.missing} viewBox={[left, top, fitWidth, fitHeight].join(' ')} role="img" aria-label={board.name + ' wiring diagram'}
    style={{ width: (zoom * 100) + '%', aspectRatio: fitWidth + ' / ' + fitHeight, '--diagram-fit': (zoom * fitWidth * 72 / fitHeight) + 'vh' }}>
    {boardImage
      ? <image href={boardImage} x={boardX} y={boardY} width={boardWidth} height={boardHeight} />
      : <g>
        <rect x="480" y={boardY + 12} width="240" height={Math.max(107, 76 + Math.ceil(terminals.size / 2) * 22)} rx="12" className="wb-diagram-node" />
        <text x="600" y={boardY + 36} textAnchor="middle">{board.name}</text>
        <text x="600" y={boardY + 54} textAnchor="middle" className="wb-diagram-pin">Schematic headers</text>
        {Array.from(terminals, ([pin, terminal]) => {
          const alias = Object.keys(board.pinAliases || {}).find(key => String(board.pinAliases[key]) === pin);
          return <text key={pin} x={terminal.x + (terminal.right ? -8 : 8)} y={terminal.y + 4} textAnchor={terminal.right ? 'end' : 'start'}
            className="wb-diagram-pin">{alias ? alias + ' / ' + gpioLabel(pin) : gpioLabel(pin)}</text>;
        })}
      </g>}
    {paths.map(({index, path, style, label}) => <path key={index} d={path} className={style}>{label && <title>{label}</title>}</path>)}
    {paths.flatMap(({index, bridges, style}) => bridges.map((bridge, i) => <g key={index + ':' + i}>
      <path d={bridge} className="wb-wire-bridge-clearance" />
      <path d={bridge} className={style} />
    </g>))}
    {junctions.filter(junction => junctions.some(other => other.end === junction.end && other.y > junction.y)).map(({x, y, net}) => <circle key={net + ':' + y} cx={x} cy={y} r="3" className="wb-wire-junction" />)}
    {artworkAndLabels}
    {labels.map(({ x, y, text }) => <text key={x + ':' + y} x={x} y={y} textAnchor="middle" className="wb-diagram-wire-label">{text}</text>)}
    {(best.score[0] > 0 || best.missing > 0) && <text x={left + fitWidth / 2} y={top + fitHeight - 9} textAnchor="middle" className="wb-diagram-warning">
      Some wires or labels are crowded. See the pin-to-pin table for details.
    </text>}
  </svg>;
}

export default function WiringDiagram({ board, rows, components, editPins, replacement }) {
  const dialog = useRef(null);
  const surface = useRef(null);
  const pointer = useRef(null);
  const [zoom, setZoom] = useState(1);
  const open = () => {
    setZoom(1);
    dialog.current.showModal();
    surface.current.scrollTo(0, 0);
  };
  const unresolved = rows.filter(row => row.issue);
  const pinIssue = unresolved.find(row => row.gpioIssue && row.esp32Pin != null);
  const notices = unresolved.length > 0 && <ul className="wb-wiring-issues">
    {unresolved.map(row => <li key={row.component + row.pinId}>{row.component} · {row.pin}: {row.issue}</li>)}
    {editPins && pinIssue &&
      <li><button type="button" className="wb-secondary" onClick={() => { if (dialog.current.open) dialog.current.close(); editPins({ ...pinIssue, replacement }); }}>Change GPIO in Project{replacement != null && ' · use GPIO ' + replacement}</button></li>}
  </ul>;
  return <section className="wb-card">
    <div className="wb-card-heading">
      <h2>Wiring diagram</h2>
      {board && <button type="button" className="wb-secondary" onClick={open}>Expand diagram</button>}
    </div>
    {!board ? <p className="wb-muted">Choose a board in Project to show it here.</p> : <>
      <button type="button" className="wb-connected-diagram wb-diagram-preview wb-circuit-surface" aria-label="Expand wiring diagram" onClick={open}>
        <Circuit board={board} rows={rows} components={components} />
      </button>
      {notices}
      <dialog ref={dialog} className="wb-diagram-dialog" aria-label="Expanded wiring diagram">
        <div className="wb-diagram-dialog-heading">
          <h2>Wiring diagram</h2>
          <div className="wb-diagram-controls">
            <button type="button" className="wb-secondary" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .25))}>−</button>
            <button type="button" className="wb-secondary" onClick={() => { setZoom(1); surface.current.scrollTo(0, 0); }}>Fit</button>
            <button type="button" className="wb-secondary" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(value => Math.min(3, value + .25))}>+</button>
            <form method="dialog"><button type="submit" className="wb-secondary" autoFocus>Close</button></form>
          </div>
        </div>
        <div ref={surface} tabIndex={0} aria-label="Scrollable wiring diagram" className={'wb-connected-diagram wb-circuit-surface' + (zoom > 1 ? ' wb-circuit-zoomed' : '')}
          onPointerDown={event => {
            if (zoom <= 1 || event.pointerType !== 'mouse' || event.button !== 0) return;
            pointer.current = { x: event.clientX, y: event.clientY, left: surface.current.scrollLeft, top: surface.current.scrollTop };
            surface.current.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => {
            if (!pointer.current) return;
            const { x, y, left, top } = pointer.current;
            surface.current.scrollTo(left + x - event.clientX, top + y - event.clientY);
          }}
          onLostPointerCapture={() => { pointer.current = null; }}>
          <Circuit board={board} rows={rows} components={components} zoom={zoom} />
        </div>
        {notices}
      </dialog>
    </>}
  </section>;
}
