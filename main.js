const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs').promises;

let mainWindow;
const DATA_PATH = path.join(__dirname, 'data');

// Crear ventana principal
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'assets', 'icon.png'),
    show: false,
    frame: true,
    resizable: true,
    fullscreenable: true
  });

  mainWindow.loadFile('index.html');
  
  // Mostrar ventana cuando esté lista
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (process.argv.includes('--dev')) {
      mainWindow.webContents.openDevTools();
    }
  });
}

// Inicializar aplicación
app.whenReady().then(() => {
  initializeDataDirectory();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Crear directorio de datos si no existe
async function initializeDataDirectory() {
  try {
    await fs.mkdir(DATA_PATH, { recursive: true });
    
    // Crear archivos iniciales si no existen
    const files = ['inventario.json', 'tecnicos.json', 'movimientos.json'];
    
    for (const file of files) {
      const filePath = path.join(DATA_PATH, file);
      try {
        await fs.access(filePath);
      } catch (error) {
        // Si no existe, crear con estructura inicial
        let initialData = [];
        if (file === 'inventario.json') {
          initialData = [
            { codigo: "MT001", descripcion: "Martillo Stanley 16oz", disponible: true },
            { codigo: "TD045", descripcion: "Taladro Bosch Professional", disponible: true },
            { codigo: "DS012", descripcion: "Destornillador Phillips", disponible: true }
          ];
        } else if (file === 'tecnicos.json') {
          initialData = [
            { id: "T001", nombre: "Juan Pérez", activo: true },
            { id: "T002", nombre: "María López", activo: true },
            { id: "T003", nombre: "Carlos Silva", activo: true }
          ];
        }
        await fs.writeFile(filePath, JSON.stringify(initialData, null, 2));
      }
    }
  } catch (error) {
    console.error('Error inicializando directorio de datos:', error);
  }
}

// IPC Handlers para comunicación con el renderer
ipcMain.handle('read-file', async (event, filename) => {
  try {
    const filePath = path.join(DATA_PATH, filename);
    const data = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.error(`Error leyendo ${filename}:`, error);
    return [];
  }
});

ipcMain.handle('write-file', async (event, filename, data) => {
  try {
    const filePath = path.join(DATA_PATH, filename);
    await fs.writeFile(filePath, JSON.stringify(data, null, 2));
    return true;
  } catch (error) {
    console.error(`Error escribiendo ${filename}:`, error);
    return false;
  }
});

ipcMain.handle('append-movimiento', async (event, movimiento) => {
  try {
    const filePath = path.join(DATA_PATH, 'movimientos.json');
    const movimientos = await fs.readFile(filePath, 'utf-8').then(data => JSON.parse(data)).catch(() => []);
    
    movimientos.push({
      id: Date.now(),
      fecha: new Date().toISOString(),
      ...movimiento
    });
    
    await fs.writeFile(filePath, JSON.stringify(movimientos, null, 2));
    return true;
  } catch (error) {
    console.error('Error guardando movimiento:', error);
    return false;
  }
});

ipcMain.handle('sync-with-dataverse', async (event) => {
  try {
    // Aquí implementarás la sincronización con Dataverse
    // Por ahora retorna éxito simulado
    console.log('Sincronizando con Dataverse...');
    
    // Simular demora de sincronización
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    return { success: true, message: 'Sincronización completada' };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

ipcMain.handle('show-dialog', async (event, type, title, message) => {
  const result = await dialog.showMessageBox(mainWindow, {
    type: type,
    title: title,
    message: message,
    buttons: ['OK', 'Cancelar']
  });
  return result.response === 0;
});