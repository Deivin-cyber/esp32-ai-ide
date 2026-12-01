const recipes = require('../db/projectRecipes.json');
const { components } = require('../db/components.json');
const { profiles } = require('../db/boardProfiles.json');

const normalize = text => String(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const contains = (text, phrase) => (' ' + text + ' ').includes(' ' + normalize(phrase) + ' ');
const failure = (error, choices) => ({ error, choices });

function planProject({ prompt, boardProfileId, componentIds = [], recipeId, previousPlan }) {
  if (!profiles.some(board => board.id === boardProfileId)) {
    return failure('Choose an exact board in the Board menu before generating firmware.');
  }
  if (!Array.isArray(componentIds) || componentIds.some(id => !components.some(component => component.id === id))) {
    return failure('Choose components from the available component catalog.');
  }

  const text = normalize(prompt);
  const boardAliases = { 'esp32-s3-devkit': ['ESP32-S3 DevKitC-1'], 'xiao-esp32s3': ['XIAO ESP32-S3'] };
  const namedBoards = profiles.filter(board => [board.id, board.name, ...(boardAliases[board.id] || [])]
    .some(name => contains(text, name)));
  const selectedBoard = profiles.find(board => board.id === boardProfileId);
  if (namedBoards.some(board => board.id !== boardProfileId) ||
      (contains(text, 'ESP32-S3') && selectedBoard.chip !== 'ESP32-S3') ||
      (contains(text, 'ESP32-WROOM') && selectedBoard.chip !== 'ESP32')) {
    return failure('The board in your request conflicts with ' + selectedBoard.name + '. Change the selected board or edit the request.');
  }

  const matches = recipes.filter(recipe => recipe.phrases.some(phrase => contains(text, phrase)));
  const recipe = recipeId ? matches.find(item => item.id === recipeId) : matches.length === 1 ? matches[0] : null;
  if (recipeId && !recipe) return failure('Choose a recipe that matches the current request.');
  if (!recipeId && matches.length > 1) {
    return failure('More than one recipe matches. Choose which project to generate.', matches.map(({ id, name }) => ({ id, name })));
  }
  const mentioned = components.filter(component => contains(text, component.id) || contains(text, component.name))
    .map(component => component.id);
  const recipeComponents = recipe?.componentIds;
  if (!recipeId && recipeComponents && mentioned.some(id => !recipeComponents.includes(id))) {
    return failure('Your request names parts outside this recipe. Edit the request or use manual component selection.');
  }
  if (recipeComponents && componentIds.some(id => !recipeComponents.includes(id))) {
    return failure('Your selected parts conflict with ' + recipe.name + '. Clear the extra parts or edit the request.');
  }
  if (!recipe && componentIds.length && mentioned.some(id => !componentIds.includes(id))) {
    return failure('Your request names parts that are not selected. Update the component selection or edit the request.');
  }

  if (!recipe && !componentIds.length && !previousPlan) {
    return failure('This request is unsupported. Try motion alarm, blinking LED, or temperature monitor, or select components manually.');
  }
  if (!recipe && !componentIds.length && previousPlan) {
    if (!/^(move|change|set)\b.*\b(?:pin|gpio)\s*\d+/i.test(prompt)) {
      return failure('Choose a supported recipe, select components manually, or request a GPIO change for this project.');
    }
    if (mentioned.some(id => !previousPlan.componentIds.includes(id))) {
      return failure('Choose a component already in this project to change its GPIO.');
    }
    return { ...previousPlan };
  }

  const behavior = recipe ? { ...recipe.behavior } : { kind: 'manual' };
  if (behavior.kind === 'blink') {
    const interval = String(prompt).match(/\b(?:every|interval(?:\s+of)?|at)\s+(\d+(?:\.\d+)?)\s*(milliseconds?|ms|seconds?|secs?|s)\b/i);
    if (interval) behavior.intervalMs = Number(interval[1]) * (/^(ms|milli)/i.test(interval[2]) ? 1 : 1000);
    if ((!interval && /\b(?:every|interval|hz)\b/.test(text)) ||
        !Number.isInteger(behavior.intervalMs) || behavior.intervalMs < behavior.minMs || behavior.intervalMs > behavior.maxMs) {
      return failure('Choose an LED interval from 100 ms to 60 seconds, such as every 500 ms.');
    }
  }
  return { recipeId: recipe?.id || null, componentIds: recipeComponents || [...new Set(componentIds)], behavior };
}

module.exports = { planProject };
