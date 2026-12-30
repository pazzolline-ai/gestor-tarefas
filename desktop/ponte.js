// Ponte entre a tela "Envio de boletos" do Painel Lucas e o programa do PC.
// Só estes recados passam; a página não ganha acesso a arquivos nem a comandos do computador.
const { contextBridge, ipcRenderer } = require('electron');
let aoMudar = null;
ipcRenderer.on('boletos:estado', (_e, estado) => { if (aoMudar) aoMudar(String(estado)); });
contextBridge.exposeInMainWorld('painelBoletos', {
  area: (r) => ipcRenderer.send('boletos:area', r ? { x: +r.x, y: +r.y, width: +r.width, height: +r.height, novo: !!r.novo } : null),
  tentar: () => ipcRenderer.send('boletos:tentar'),
  janela: () => ipcRenderer.send('boletos:janela'),
  estado: (f) => { aoMudar = typeof f === 'function' ? f : null; }
});
