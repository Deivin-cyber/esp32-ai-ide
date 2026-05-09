# ESP32-S3 AI IDE

A full-stack AI-powered web IDE tailored for ESP32-S3, similar to a lightweight VS Code + Arduino Cloud IDE.

## Features
- **Natural Language Prompt Input:** Users can type their project ideas in natural language.
- **AI Module Selection Pipeline:** Understands the request and extracts required components, cross-referencing an internal verified modules database.
- **Code Assembly Engine:** Assembles a complete and safe `.ino` sketch out of verified components, handling global variables, setup blocks, loop logic, and includes.
- **Arduino CLI Compiler:** Automatically compiles code into binary firmware targeting the ESP32-S3.
- **Monaco Editor UI:** VS Code-like interface for editing the generated code if needed.
- **Web Serial Flash Interface:** Simulates or connects directly to the COM port to flash the generated `.bin` onto the ESP32-S3 straight from the browser.

## Directory Structure
- `/backend`: Node.js + Express backend orchestrating the AI, Code Engine, Arduino CLI compilation, and Workspace Management.
  - `/ai/pipeline.js`: Mock AI parsing system.
  - `/engine/assembler.js`: Assembles the `.ino` project.
  - `/compiler/arduino.js`: Shells out to `arduino-cli`.
  - `/db/components.json`: Verified module database.
  - `/workspaces`: Temporary generated project storage.
- `/frontend`: React + Vite + Tailwind CSS UI running Monaco Editor.

## Requirements
- **Node.js**: v18+ recommended.
- **Arduino CLI**: Required on the backend machine if you want actual compilation. 
  - Install via: `curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | sh`
  - Setup ESP32 core: `arduino-cli core install esp32:esp32`
- **Modern Browser**: Chrome/Edge/Opera required for Web Serial API support (Flashing).

## Setup Instructions

### 1. Backend Setup
1. Open terminal and navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Install backend dependencies:
   ```bash
   npm install
   ```
3. Start the backend server:
   ```bash
   npm start
   # or npm run dev for nodemon
   ```
   *The backend will run on `http://localhost:3000`.*

### 2. Frontend Setup
1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install frontend dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   *The frontend will run on `http://localhost:5173`.*

## Usage
1. Open your browser and go to the frontend URL (e.g., `http://localhost:5173`).
2. You will be greeted by the AI Prompt screen. Type a prompt like:
   `"Create a smoke detector with MQ2 and a Buzzer"`
3. Click "Generate Code". The system will select the verified modules and switch to the VS Code-like Monaco editor.
4. Review the generated C++ code.
5. Click **"Compile"** in the top bar to build the `.bin` using Arduino CLI.
6. Connect your ESP32-S3 via USB.
7. Click **"Connect"** in the top right to select your Serial Port via Web Serial API.
8. Click **"Flash"** to upload the firmware directly to the board.
