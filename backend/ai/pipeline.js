const fs = require('fs');
const path = require('path');

// Mock AI pipeline for module selection
// In production, this would call an LLM (like Gemini or OpenAI) to map the prompt to modules
class AIPipeline {
  constructor() {
    this.dbPath = path.join(__dirname, '../db/components.json');
    this.componentsDb = JSON.parse(fs.readFileSync(this.dbPath, 'utf8'));
  }

  async processPrompt(prompt) {
    console.log(`[AI Pipeline] Processing prompt: "${prompt}"`);
    const promptLower = prompt.toLowerCase();
    
    // Extracted intelligence (Simulated LLM output)
    const result = {
      board: "ESP32-S3",
      inputs: [],
      outputs: [],
      features: []
    };

    // Keyword based extraction for the sake of the standalone demo
    const availableComponents = this.componentsDb.components;
    
    availableComponents.forEach(comp => {
      const keywords = comp.name.toLowerCase().split(' ').concat(comp.id.toLowerCase());
      const isMatch = keywords.some(kw => promptLower.includes(kw) || promptLower.includes(comp.id.toLowerCase()));
      
      // Additional semantic matches
      if ((promptLower.includes('smoke') || promptLower.includes('gas')) && comp.id === 'MQ2') result.inputs.push(comp.id);
      if (promptLower.includes('temp') && comp.id === 'DHT11') result.inputs.push(comp.id);
      if (promptLower.includes('motion') && comp.id === 'PIR') result.inputs.push(comp.id);
      if ((promptLower.includes('beep') || promptLower.includes('alert') || promptLower.includes('buzzer')) && comp.id === 'Buzzer') result.outputs.push(comp.id);
      if (promptLower.includes('light') && comp.id === 'LED') result.outputs.push(comp.id);
      if (promptLower.includes('switch') && comp.id === 'Relay') result.outputs.push(comp.id);
    });

    // Deduplicate
    result.inputs = [...new Set(result.inputs)];
    result.outputs = [...new Set(result.outputs)];

    // If nothing matched, provide a basic fallback or empty
    if (result.inputs.length === 0 && result.outputs.length === 0) {
      result.outputs.push('LED'); // Default basic component
    }

    // Determine features (e.g. WiFi if mentioned)
    if (promptLower.includes('wifi')) {
      result.features.push('WiFi');
    }

    console.log(`[AI Pipeline] Extracted modules:`, result);
    return result;
  }
}

module.exports = new AIPipeline();
