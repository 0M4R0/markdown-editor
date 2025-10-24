const { ipcRenderer, shell } = require("electron");

const editorEl = document.getElementById("editor");
const preview = document.getElementById("preview");

// Toolbar buttons
const boldBtn = document.getElementById("bold");
const italicBtn = document.getElementById("italic");
const headingBtn = document.getElementById("heading");
const linkBtn = document.getElementById("link");
const listBtn = document.getElementById("list");
const olBtn = document.getElementById("ol");

let currentFile = null;
let isModified = false;

const editor = CodeMirror(editorEl, {
  mode: "markdown",
  lineNumbers: true,
  lineWrapping: true,
  theme: "neo",
  gutters: ["CodeMirror-linenumbers"],
});

// example of initial text
const initial = `## Hello, World!

\`\`\`
 Ctrl + N -> Create a new file
  Ctrl + O ->  Open an existing Markdown file (.md)
  Ctrl + S ->  Save the current file
\`\`\`
`;
editor.setValue(initial);

// Render markdown
const renderPreview = () => {
  const md = editor.getValue();
  const html = marked.parse(md);
  preview.innerHTML = DOMPurify.sanitize(html);
};

// Fire render with every change
let renderTimer = null;
editor.on("change", () => {
  scheduleRender();

  // Detect changes on the editor
  isModified = true;
  ipcRenderer.send("set-modified", true);
});

// Avoid multiple renders
const scheduleRender = () => {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderPreview, 200); // 200ms delay
};

// Markdown toolbar functions
const wrapSelectedText = (before, after = before) => {
  const doc = editor.getDoc();
  const selection = doc.getSelection();
  const cursor = doc.getCursor();

  doc.replaceSelection(`${before}${selection}${after}`);
  if (!selection) {
    doc.setCursor({
      line: cursor.line,
      ch: cursor.ch + before.length,
    });
  }
  editor.focus();
};

boldBtn.onclick = () => wrapSelectedText("**", "**");
italicBtn.onclick = () => wrapSelectedText("*", "*");
headingBtn.onclick = () => wrapSelectedText("# ", "");
linkBtn.onclick = () => wrapSelectedText("[", "]()");
listBtn.onclick = () => wrapSelectedText("- ", "");
olBtn.onclick = () => wrapSelectedText("1. ", "");

// File methods
// Create new markdown
async function createFile() {
  const check = await ipcRenderer.invoke("new-file");

  if (check.shouldSave) {
    await saveFile(); // Save the file before creating another
    editor.setValue(initial);
    currentFile = null;
    isModified = false;
    ipcRenderer.send("set-modified", false);
  } else if (check.shouldContinue) {
    editor.setValue(initial);
    currentFile = null;
    isModified = false;
    ipcRenderer.send("set-modified", false);
  }
}

// Save currentFile
async function saveFile() {
  const content = editor.getValue();
  const result = await ipcRenderer.invoke("save-file", { content });

  if (!result.canceled) {
    currentFile = result.filePath;
    isModified = false;
    ipcRenderer.send("set-modified", false);
  }
}

// Open file
async function openFile() {
  // If there are unsaved changes, ask the user
  const check = await ipcRenderer.invoke("check-unsaved");
  if (check.shouldSave) {
    await saveFile();
  } else if (!check.shouldContinue) {
    return; // cancel
  }

  const result = await ipcRenderer.invoke("open-file-dialog");
  if (!result.canceled) {
    editor.setValue(result.content);
    currentFile = result.filePath;
    isModified = false;
    ipcRenderer.send("set-modified", false);
  }
}

// Shortcuts
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.key === "o") {
    event.preventDefault();
    openFile();
  } else if (event.ctrlKey && event.key === "s") {
    event.preventDefault();
    saveFile();
  } else if (event.ctrlKey && event.key === "n") {
    event.preventDefault();
    createFile();
  }
});

// Disable links
preview.getWrapperElement().addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (link) {
    event.preventDefault();
    shell.openExternal(link.href);
  }
});

renderPreview();
