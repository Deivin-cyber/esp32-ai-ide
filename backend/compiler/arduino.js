const { exec } = require('child_process');
const path = require('path');
const fs = require('fs-extra');

class ArduinoCompiler {
  constructor() {
    this.fqbn = "esp32:esp32:esp32s3";
    this.workspacesDir = path.join(__dirname, '../workspaces');
    fs.ensureDirSync(this.workspacesDir);
  }

  async compile(workspaceId, sourceCode) {
    return new Promise(async (resolve, reject) => {
      console.log(`[Compiler] Starting compile for workspace: ${workspaceId}`);
      
      const projectDir = path.join(this.workspacesDir, workspaceId);
      const sketchPath = path.join(projectDir, `${workspaceId}.ino`);
      
      try {
        // Create workspace and write code
        await fs.ensureDir(projectDir);
        await fs.writeFile(sketchPath, sourceCode);
        
        // Build the compilation command
        // Note: this assumes arduino-cli is installed and configured on the host system
        const buildPath = path.join(projectDir, 'build');
        const cmd = `arduino-cli compile --fqbn ${this.fqbn} --build-path "${buildPath}" "${projectDir}"`;
        
        console.log(`[Compiler] Executing: ${cmd}`);
        
        exec(cmd, (error, stdout, stderr) => {
          let binPath = path.join(buildPath, `${workspaceId}.ino.bin`);
          let success = true;
          
          if (error) {
            console.error(`[Compiler] Compile failed: ${error.message}`);
            success = false;
          }

          resolve({
            success: success,
            logs: stdout + "\n" + stderr,
            binPath: success ? binPath : null,
            projectDir: projectDir
          });
        });
        
      } catch (err) {
        console.error('[Compiler] Setup error:', err);
        reject(err);
      }
    });
  }
}

module.exports = new ArduinoCompiler();
