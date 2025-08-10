// Estado global de la aplicación
class InventarioApp {
    constructor() {
        this.tecnicos = [];
        this.inventario = [];
        this.movimientos = [];
        this.carritoActual = [];
        this.tecnicoActual = null;
        this.entregasHoy = 0;
        this.ultimoTecnico = '';
        
        this.init();
    }

    async init() {
        await this.cargarDatos();
        this.setupEventListeners();
        this.actualizarInterfaz();
        this.actualizarHora();
        
        // Focus automático en el campo de técnico
        document.getElementById('tecnico-input').focus();
    }

    async cargarDatos() {
        try {
            this.tecnicos = await window.electronAPI.readFile('tecnicos.json');
            this.inventario = await window.electronAPI.readFile('inventario.json');
            this.movimientos = await window.electronAPI.readFile('movimientos.json');
            
            // Calcular entregas de hoy
            const hoy = new Date().toDateString();
            this.entregasHoy = this.movimientos.filter(m => 
                new Date(m.fecha).toDateString() === hoy
            ).length;
            
            if (this.movimientos.length > 0) {
                const ultimo = this.movimientos[this.movimientos.length - 1];
                this.ultimoTecnico = `${ultimo.tecnicoNombre} - ${new Date(ultimo.fecha).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
            }
        } catch (error) {
            console.error('Error cargando datos:', error);
            this.mostrarToast('Error cargando datos', 'error');
        }
    }

    setupEventListeners() {
        // Eventos de identificación de técnico
        const tecnicoInput = document.getElementById('tecnico-input');
        const tecnicoSearch = document.getElementById('tecnico-search');
        
        tecnicoInput.addEventListener('input', (e) => this.buscarTecnicoPorCodigo(e.target.value));
        tecnicoInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.value.trim()) {
                this.seleccionarTecnicoPorCodigo(e.target.value.trim());
            }
        });
        
        tecnicoSearch.addEventListener('input', (e) => this.buscarTecnicoPorNombre(e.target.value));
        
        // Eventos de escaneo de herramientas
        const herramientaInput = document.getElementById('herramienta-input');
        const herramientaSearch = document.getElementById('herramienta-search');
        
        herramientaInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.value.trim()) {
                this.agregarHerramientaPorCodigo(e.target.value.trim());
            }
        });
        
        herramientaSearch.addEventListener('input', (e) => this.buscarHerramientaPorDesc(e.target.value));
        
        // Botones
        document.getElementById('cambiar-tecnico').addEventListener('click', () => this.cambiarTecnico());
        document.getElementById('finalizar-entrega').addEventListener('click', () => this.finalizarEntrega());
        document.getElementById('cancelar-entrega').addEventListener('click', () => this.cancelarEntrega());
        document.getElementById('ver-movimientos').addEventListener('click', () => this.mostrarMovimientos());
        document.getElementById('ver-movimientos-inicio').addEventListener('click', () => this.mostrarMovimientos());
        document.getElementById('sincronizar-ahora').addEventListener('click', () => this.sincronizarManual());
        document.getElementById('volver-inicio').addEventListener('click', () => this.volverInicio());
        document.getElementById('sync-manual').addEventListener('click', () => this.sincronizarManual());
        
        // Modal
        document.getElementById('modal-confirm').addEventListener('click', () => this.confirmarModal());
        document.getElementById('modal-cancel').addEventListener('click', () => this.cerrarModal());
    }

    buscarTecnicoPorCodigo(codigo) {
        if (!codigo) return;
        
        const tecnico = this.tecnicos.find(t => t.id.toLowerCase() === codigo.toLowerCase());
        if (tecnico) {
            this.seleccionarTecnico(tecnico);
        }
    }

    seleccionarTecnicoPorCodigo(codigo) {
        const tecnico = this.tecnicos.find(t => t.id.toLowerCase() === codigo.toLowerCase());
        if (tecnico) {
            this.seleccionarTecnico(tecnico);
            window.electronAPI.playBeep('success');
        } else {
            this.mostrarToast('Técnico no encontrado', 'error');
            window.electronAPI.playBeep('error');
        }
    }

    buscarTecnicoPorNombre(nombre) {
        const sugerencias = document.getElementById('tecnico-suggestions');
        
        if (!nombre.trim()) {
            sugerencias.innerHTML = '';
            return;
        }
        
        const coincidencias = this.tecnicos.filter(t => 
            t.nombre.toLowerCase().includes(nombre.toLowerCase()) && t.activo
        ).slice(0, 5);
        
        sugerencias.innerHTML = coincidencias.map(t => 
            `<div class="suggestion-item" onclick="app.seleccionarTecnicoDesdeNombre('${t.id}')">
                <strong>${t.nombre}</strong> - ${t.id}
            </div>`
        ).join('');
    }

    seleccionarTecnicoDesdeNombre(tecnicoId) {
        const tecnico = this.tecnicos.find(t => t.id === tecnicoId);
        if (tecnico) {
            this.seleccionarTecnico(tecnico);
            window.electronAPI.playBeep('success');
        }
    }

    seleccionarTecnico(tecnico) {
        this.tecnicoActual = tecnico;
        this.carritoActual = [];
        this.mostrarPantallaHerramientas();
        this.actualizarInterfaz();
        
        // Limpiar campos
        document.getElementById('tecnico-input').value = '';
        document.getElementById('tecnico-search').value = '';
        document.getElementById('tecnico-suggestions').innerHTML = '';
        
        // Focus automático en campo de herramientas
        setTimeout(() => {
            document.getElementById('herramienta-input').focus();
        }, 100);
    }

    agregarHerramientaPorCodigo(codigo) {
        const herramienta = this.inventario.find(h => 
            h.codigo.toLowerCase() === codigo.toLowerCase()
        );
        
        if (!herramienta) {
            this.mostrarToast('Herramienta no encontrada', 'error');
            window.electronAPI.playBeep('error');
            return;
        }
        
        if (!herramienta.disponible) {
            this.mostrarToast('Herramienta no disponible', 'error');
            window.electronAPI.playBeep('error');
            return;
        }
        
        // Verificar si ya está en el carrito
        if (this.carritoActual.find(item => item.codigo === herramienta.codigo)) {
            this.mostrarToast('Herramienta ya está en el carrito', 'error');
            window.electronAPI.playBeep('error');
            return;
        }
        
        this.carritoActual.push({...herramienta});
        document.getElementById('herramienta-input').value = '';
        
        this.actualizarCarrito();
        this.mostrarToast(`Agregada: ${herramienta.descripcion}`, 'success');
        window.electronAPI.playBeep('success');
    }

    buscarHerramientaPorDesc(descripcion) {
        const sugerencias = document.getElementById('herramienta-suggestions');
        
        if (!descripcion.trim()) {
            sugerencias.innerHTML = '';
            return;
        }
        
        const coincidencias = this.inventario.filter(h => 
            h.descripcion.toLowerCase().includes(descripcion.toLowerCase()) && h.disponible
        ).slice(0, 8);
        
        sugerencias.innerHTML = coincidencias.map(h => 
            `<div class="suggestion-item" onclick="app.agregarHerramientaDesdeSugerencia('${h.codigo}')">
                <strong>${h.codigo}</strong> - ${h.descripcion}
            </div>`
        ).join('');
    }

    agregarHerramientaDesdeSugerencia(codigo) {
        this.agregarHerramientaPorCodigo(codigo);
        document.getElementById('herramienta-search').value = '';
        document.getElementById('herramienta-suggestions').innerHTML = '';
        document.getElementById('herramienta-input').focus();
    }

    removerDelCarrito(codigo) {
        this.carritoActual = this.carritoActual.filter(item => item.codigo !== codigo);
        this.actualizarCarrito();
        window.electronAPI.playBeep('success');
    }

    actualizarCarrito() {
        const lista = document.getElementById('carrito-lista');
        const count = document.getElementById('carrito-count');
        const finalizar = document.getElementById('finalizar-entrega');
        
        count.textContent = this.carritoActual.length;
        finalizar.disabled = this.carritoActual.length === 0;
        
        lista.innerHTML = this.carritoActual.map(item => 
            `<div class="carrito-item">
                <div class="carrito-item-info">
                    <div class="carrito-item-codigo">✅ ${item.codigo}</div>
                    <div class="carrito-item-desc">${item.descripcion}</div>
                </div>
                <button class="carrito-item-remove" onclick="app.removerDelCarrito('${item.codigo}')">
                    ❌
                </button>
            </div>`
        ).join('');
    }

    async finalizarEntrega() {
        if (this.carritoActual.length === 0) return;
        
        const confirmar = await this.mostrarModal(
            'Confirmar Entrega',
            `¿Finalizar entrega de ${this.carritoActual.length} herramientas a ${this.tecnicoActual.nombre}?`
        );
        
        if (!confirmar) return;
        
        try {
            // Cambiar estado de herramientas a no disponibles
            this.carritoActual.forEach(item => {
                const herramienta = this.inventario.find(h => h.codigo === item.codigo);
                if (herramienta) {
                    herramienta.disponible = false;
                }
            });
            
            // Registrar movimiento
            const movimiento = {
                tecnicoId: this.tecnicoActual.id,
                tecnicoNombre: this.tecnicoActual.nombre,
                tipo: 'ENTREGA',
                herramientas: this.carritoActual.map(h => ({
                    codigo: h.codigo,
                    descripcion: h.descripcion
                })),
                cantidad: this.carritoActual.length
            };
            
            // Guardar cambios
            await window.electronAPI.writeFile('inventario.json', this.inventario);
            await window.electronAPI.appendMovimiento(movimiento);
            
            // Actualizar estadísticas
            this.entregasHoy++;
            this.ultimoTecnico = `${this.tecnicoActual.nombre} - ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
            
            // Limpiar y volver a pantalla inicial
            this.carritoActual = [];
            this.tecnicoActual = null;
            this.mostrarPantallaTecnico();
            this.actualizarInterfaz();
            
            this.mostrarToast('Entrega registrada exitosamente', 'success');
            window.electronAPI.playBeep('finish');
            
            // Focus automático en campo de técnico
            setTimeout(() => {
                document.getElementById('tecnico-input').focus();
            }, 100);
            
        } catch (error) {
            console.error('Error finalizando entrega:', error);
            this.mostrarToast('Error al finalizar entrega', 'error');
            window.electronAPI.playBeep('error');
        }
    }

    cancelarEntrega() {
        if (this.carritoActual.length === 0) {
            this.cambiarTecnico();
            return;
        }
        
        this.mostrarModal(
            'Cancelar Entrega',
            '¿Estás seguro de cancelar la entrega actual? Se perderán todos los items escaneados.'
        ).then(confirmar => {
            if (confirmar) {
                this.carritoActual = [];
                this.cambiarTecnico();
            }
        });
    }

    cambiarTecnico() {
        this.tecnicoActual = null;
        this.carritoActual = [];
        this.mostrarPantallaTecnico();
        this.actualizarInterfaz();
        
        setTimeout(() => {
            document.getElementById('tecnico-input').focus();
        }, 100);
    }

    async sincronizarManual() {
        this.mostrarPantallaSync();
        
        try {
            const resultado = await window.electronAPI.syncWithDataverse();
            
            if (resultado.success) {
                this.mostrarToast('Sincronización completada', 'success');
                setTimeout(() => {
                    this.mostrarPantallaTecnico();
                    this.actualizarInterfaz();
                }, 2000);
            } else {
                throw new Error(resultado.message);
            }
            
        } catch (error) {
            console.error('Error en sincronización:', error);
            this.mostrarToast('Error en sincronización', 'error');
            document.getElementById('sync-manual').style.display = 'block';
            document.getElementById('sync-status').textContent = 'Error en sincronización. Haz clic para reintentar.';
        }
    }

    volverInicio() {
        this.mostrarPantallaTecnico();
        this.actualizarInterfaz();
        setTimeout(() => {
            document.getElementById('tecnico-input').focus();
        }, 100);
    }

    mostrarMovimientos() {
        this.cambiarPantalla('movimientos-screen');
        this.actualizarMovimientos();
    }

    actualizarMovimientos() {
        // Actualizar estadísticas
        const hoy = new Date().toDateString();
        const movimientosHoy = this.movimientos.filter(m => 
            new Date(m.fecha).toDateString() === hoy
        );
        
        document.getElementById('total-movimientos').textContent = this.movimientos.length;
        document.getElementById('movimientos-hoy').textContent = movimientosHoy.length;
        document.getElementById('movimientos-pendientes').textContent = this.movimientos.length; // Todos están pendientes hasta sincronizar
        
        // Mostrar lista de movimientos (últimos 10)
        const lista = document.getElementById('movimientos-lista');
        const ultimosMovimientos = [...this.movimientos].reverse().slice(0, 10);
        
        if (ultimosMovimientos.length === 0) {
            lista.innerHTML = '<div class="no-movimientos">No hay movimientos registrados</div>';
            return;
        }
        
        lista.innerHTML = ultimosMovimientos.map(mov => `
            <div class="movimiento-item">
                <div class="movimiento-header">
                    <div class="movimiento-tecnico">
                        👤 ${mov.tecnicoNombre} (${mov.tecnicoId})
                    </div>
                    <div class="movimiento-fecha">
                        📅 ${new Date(mov.fecha).toLocaleString('es-ES', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                        })}
                    </div>
                </div>
                <div class="movimiento-info">
                    <strong>📦 ${mov.cantidad} herramientas entregadas:</strong>
                </div>
                <div class="movimiento-herramientas">
                    ${mov.herramientas.map(h => `
                        <div class="herramienta-item">
                            <span class="herramienta-codigo">${h.codigo}</span> - ${h.descripcion}
                        </div>
                    `).join('')}
                </div>
            </div>
        `).join('');
    }

    mostrarPantallaTecnico() {
        this.cambiarPantalla('tecnico-screen');
    }

    mostrarPantallaHerramientas() {
        this.cambiarPantalla('herramientas-screen');
    }

    mostrarPantallaSync() {
        this.cambiarPantalla('sync-screen');
        
        // Simular progreso
        let progreso = 0;
        const progressBar = document.querySelector('.progress-fill');
        const status = document.getElementById('sync-status');
        
        const interval = setInterval(() => {
            progreso += Math.random() * 15;
            if (progreso > 100) progreso = 100;
            
            progressBar.style.width = progreso + '%';
            
            if (progreso < 30) {
                status.textContent = 'Conectando con Dataverse...';
            } else if (progreso < 70) {
                status.textContent = 'Enviando datos locales...';
            } else if (progreso < 95) {
                status.textContent = 'Actualizando inventario...';
            } else {
                status.textContent = 'Finalizando sincronización...';
                clearInterval(interval);
            }
        }, 200);
    }

    cambiarPantalla(pantallaId) {
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });
        document.getElementById(pantallaId).classList.add('active');
    }

    actualizarInterfaz() {
        // Actualizar estadísticas
        document.getElementById('entregas-hoy').textContent = `📊 Entregas de hoy: ${this.entregasHoy}`;
        document.getElementById('ultimo-tecnico').textContent = `🕐 Último: ${this.ultimoTecnico || 'Ninguno'}`;
        
        // Actualizar técnico actual
        if (this.tecnicoActual) {
            document.getElementById('tecnico-actual').textContent = `👤 ${this.tecnicoActual.nombre} (${this.tecnicoActual.id})`;
        }
        
        // Actualizar técnicos recientes
        const recientes = document.getElementById('tecnicos-recientes');
        const ultimosTecnicos = [...new Set(this.movimientos.slice(-5).map(m => ({
            id: m.tecnicoId,
            nombre: m.tecnicoNombre
        })))];
        
        recientes.innerHTML = ultimosTecnicos.map(t => 
            `<div class="recent-item" onclick="app.seleccionarTecnicoPorCodigo('${t.id}')">
                ${t.nombre} - ${t.id}
            </div>`
        ).join('');
        
        this.actualizarCarrito();
    }

    actualizarHora() {
        const horaActual = document.getElementById('hora-actual');
        if (horaActual) {
            horaActual.textContent = `🕐 ${new Date().toLocaleTimeString('es-ES', { 
                hour: '2-digit', 
                minute: '2-digit' 
            })}`;
        }
        
        setTimeout(() => this.actualizarHora(), 60000); // Actualizar cada minuto
    }

    mostrarModal(titulo, mensaje) {
        return new Promise((resolve) => {
            const modal = document.getElementById('modal');
            const modalTitle = document.getElementById('modal-title');
            const modalMessage = document.getElementById('modal-message');
            
            modalTitle.textContent = titulo;
            modalMessage.textContent = mensaje;
            modal.classList.add('active');
            
            this._modalResolver = resolve;
        });
    }

    confirmarModal() {
        const modal = document.getElementById('modal');
        modal.classList.remove('active');
        if (this._modalResolver) {
            this._modalResolver(true);
        }
    }

    cerrarModal() {
        const modal = document.getElementById('modal');
        modal.classList.remove('active');
        if (this._modalResolver) {
            this._modalResolver(false);
        }
    }

    mostrarToast(mensaje, tipo = 'info') {
        const toast = document.getElementById('toast');
        toast.textContent = mensaje;
        toast.className = `toast ${tipo} show`;
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }
}

// Instancia global de la aplicación
let app;

// Inicializar cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', () => {
    app = new InventarioApp();
});

// Prevenir comportamientos por defecto que puedan interferir
document.addEventListener('keydown', (e) => {
    // Prevenir F5 y Ctrl+R para evitar recargar accidentalmente
    if (e.key === 'F5' || (e.ctrlKey && e.key === 'r')) {
        e.preventDefault();
    }
});