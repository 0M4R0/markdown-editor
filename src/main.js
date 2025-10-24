const {
  app,
  BrowserWindow,
  globalShortcut,
  Menu,
  dialog,
  ipcMain,
  shell,
} = require("electron");
const fs = require("fs");
const path = require("path");

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require("electron-squirrel-startup")) {
  app.quit();
}

let currentFile = null;
let isModified = false;
const message_unsaved = "You have unsaved changes. Do you want to save them?";

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 700,
    center: true, // Center the window on the screen
    resizable: true,
    title: "Markdown Editor",
    icon: path.join(__dirname, "assets", "letter-m.png"),
    fullscreenable: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
  });

  const indexFile = path.join(__dirname, "index.html");
  win.loadFile(indexFile);

  win.setMenuBarVisibility(false); // Hide the menu bar
  Menu.setApplicationMenu(null);
  // win.webContents.openDevTools(); // Open the developer tools

  // Files

  ipcMain.handle("new-file", async () => {
    if (!isModified) {
      currentFile = null;
      return {
        shouldContinue: true,
      };
    }

    const result = await dialog.showMessageBox({
      type: "warning",
      title: "Unsaved changes",
      message: message_unsaved,
      buttons: ["Save", "Discard", "Cancel"],
      defaultId: 0,
      cancelId: 2,
    });

    if (result.response === 0) {
      return {
        shouldSave: true, // Save first
      };
    } else if (result.response === 1) {
      currentFile = null;
      isModified = false;
      return {
        shouldContinue: true, // Discard and continue
      };
    } else {
      return {
        shouldContinue: false, // Cancel
      };
    }
  });

  // Open file dialog
  ipcMain.handle("open-file-dialog", async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      filters: [
        {
          name: "Markdown",
          extensions: ["md", "markdown"],
        },
      ],
      properties: ["openFile"],
    });

    if (canceled) {
      return {
        canceled: true,
      };
    }

    const filePath = filePaths[0];
    const content = fs.readFileSync(filePath, "utf-8");
    currentFile = filePath;
    isModified = false;
    return {
      canceled: false,
      content,
      filePath,
    };
  });

  // Save file
  ipcMain.handle("save-file", async (_, { content }) => {
    let savePath = currentFile;

    if (!savePath) {
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: "Save Markdown File",
        defaultPath: "untitled.md",
        filters: [
          {
            name: "Markdown",
            extensions: ["md", "markdown"],
          },
        ],
      });

      if (canceled) {
        return {
          canceled: true,
        };
      }

      savePath = filePath;
    }

    fs.writeFileSync(savePath, content, "utf-8");
    currentFile = savePath;
    isModified = false;
    return {
      canceled: false,
      filePath: currentFile,
    };
  });

  ipcMain.on("set-modified", (_, modified) => {
    isModified = modified;
  });

  // Check
  ipcMain.handle("check-unsaved", async () => {
    if (!isModified) {
      return {
        shouldContinue: true,
      };
    }
    const result = await dialog.showMessageBox(win, {
      type: "warning",
      title: "Unsaved changes",
      message: message_unsaved,
      buttons: ["Save", "Discard", "Cancel"],
      defaultId: 0,
      cancelId: 2,
    });

    if (result.response === 0) {
      return {
        shouldSave: true, // Save changes
      };
    }
    if (result.response === 1) {
      return {
        shouldSave: false, // Discard changes
      };
    }
    return {
      shouldContinue: false, // Cancel
    };
  });

  // Disable links
  win.webContents.setWindowOpenHandler(({ url }) => {
    // Open links in default browser
    shell.openExternal(url);
    return { action: "deny" }; // Prevent navigation
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (url !== win.webContents.getURL()) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Disable zoom shortcuts
app.whenReady().then(() => {
  globalShortcut.register("CommandOrControl+=", () => {});
  globalShortcut.register("CommandOrControl+-", () => {});
  globalShortcut.register("CommandOrControl+0", () => {});
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
