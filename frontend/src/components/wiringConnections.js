export function resolveWiringRows(rows, board, components) {
  return rows.flatMap(row => {
    const component = components.find(item => item.id === row.componentId || item.name === row.component);
    const wiring = component?.wiring;
    const requested = row.allocated === false ? row.requestedPin ?? row.esp32Pin : row.esp32Pin;
    const pinText = String(requested ?? '').replace(/^GPIO\s*/i, '');
    const gpio = /^\d+$/.test(pinText) ? Number(pinText) : null;
    const assigned = row.allocated !== false && gpio !== null;
    const exposed = board.diagramHeaders ? Object.values(board.diagramHeaders).flat() : board.diagramPins || board.availablePins;
    const unavailable = gpio !== null && exposed && !exposed.includes(gpio);
    const boardUnverified = !exposed && !board.diagramHeaders;
    const targetIssue = unavailable
      ? 'GPIO ' + gpio + ' is not exposed on ' + board.name + '. Select a different GPIO.'
      : !assigned ? 'Choose a valid GPIO for this component.'
        : boardUnverified ? 'Confirm the exposed header on your specific board.' : null;

    const driverCircuit = wiring?.driverCircuit;
    const driverReady = driverCircuit?.confirmed === true && driverCircuit.supplyLabel && driverCircuit.outputLabel;
    const terminals = wiring?.pins || [];
    const pins = terminals.map(pin => {
      const signal = pin.to === 'gpio';
      const driverNet = driverReady && !targetIssue ? driverCircuit.leadNets?.[pin.id] : null;
      const external = driverNet === 'supply' ? driverCircuit.supplyLabel : driverNet === 'output' ? driverCircuit.outputLabel : null;
      const target = signal ? gpio : external || pin.to;
      const railUnavailable = target && !signal && !external && !board.diagramPower?.includes(target);
      const issue = external ? null : signal ? targetIssue || pin.note : railUnavailable ? 'Confirm this rail on your board.' : pin.id === 'NC' ? null : pin.note;
      return {
        gpioIssue: signal ? targetIssue : null, componentId: row.componentId, instanceId: row.instanceId, modelName: wiring?.schematic ? wiring.variant : undefined, component: row.component, pin: pin.label, pinId: pin.id, anchor: pin.anchor, resistor: pin.resistor,
        external, esp32Pin: target, allocated: Boolean(target !== null && target !== undefined && !issue),
        issue, description: issue || pin.description || pin.note || (pin.resistor ? 'Through ' + pin.resistor : wiring.variant),
      };
    });
    if (!terminals.some(pin => pin.to === 'gpio')) {
      const driverIssue = wiring?.driver || wiring?.diagramIssue || 'Confirm the signal, supply, and ground positions for your exact module.';
      const issue = [targetIssue || (wiring?.driver ? 'GPIO ' + gpio + ' is assigned for driver control.' : null),
        driverReady ? null : driverIssue].filter(Boolean).join(' ');
      pins.push({
        ...row, pin: wiring?.driver ? 'Driver control' : 'Signal', pinId: 'signal', esp32Pin: gpio,
        allocated: false, gpioIssue: targetIssue, description: issue, issue: driverReady && !targetIssue ? null : issue,
      });
    }
    return pins;
  });
}

export function suggestReplacementPin(board, allocations, occupiedPins = []) {
  const exposed = board.diagramHeaders ? Object.values(board.diagramHeaders).flat() : board.diagramPins || board.availablePins || [];
  const occupied = new Set([...occupiedPins, ...Object.values(allocations).map(item => item?.pin)]);
  const excluded = new Set([...board.gpio?.reserved || [], ...board.gpio?.inputOnly || [], ...board.gpio?.strapping || [],
    ...Object.values(board.onboard || {}).map(item => item?.pin)]);
  return [5, ...board.autoAssignPins || []].find(pin => board.autoAssignPins?.includes(pin) &&
    exposed.includes(pin) && !occupied.has(pin) && !excluded.has(pin));
}
