const { exec } = require('child_process');
const path = require('path');
const fs = require('fs-extra');

class ArduinoCompiler {
  constructor() {
    this.fqbn = "esp32:esp32:esp32s3";
    this.workspacesDir = path.join(__dirname, '../workspaces');
    fs.ensureDirSync(this.workspacesDir);
  }

  async compile(workspaceId, sourceCode, options = {}) {
    return new Promise(async (resolve, reject) => {
      const fqbn = options.fqbn || this.fqbn;
      console.log(`[Compiler] Starting compile for workspace: ${workspaceId} (fqbn: ${fqbn})`);

      const projectDir = path.join(this.workspacesDir, workspaceId);
      const sketchPath = path.join(projectDir, `${workspaceId}.ino`);

      try {
        await fs.ensureDir(projectDir);
        await fs.writeFile(sketchPath, sourceCode);

        const buildPath = path.join(projectDir, 'build');
        const cmd = `arduino-cli compile --fqbn ${fqbn} --build-path "${buildPath}" "${projectDir}"`;
        
        console.log(`[Compiler] Executing: ${cmd}`);
        
        exec(cmd, async (error, stdout, stderr) => {
          let binPath = path.join(buildPath, `${workspaceId}.ino.bin`);
          let success = !error;

          if (error) {
            console.error(`[Compiler] Compile failed: ${error.message}`);
          } else if (!(await fs.pathExists(binPath))) {
            console.error(`[Compiler] Compile reported success but bin missing: ${binPath}`);
            success = false;
          }

          resolve({
            success,
            logs: stdout + '\n' + stderr,
            binPath: success ? binPath : null,
            projectDir,
            buildPath: success ? buildPath : null,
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
