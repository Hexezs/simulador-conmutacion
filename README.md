# NetSwitch 3D — Simulador Interactivo de Conmutación de Redes

Simulador 3D minimalista en tema claro con sonido sintetizado (Web Audio API) que representa de forma interactiva:

1. **Conmutación de Circuitos:** Establecimiento de camino dedicado (*Call Setup*), flujo continuo sin almacenamiento intermedio y liberación (*Teardown*).
2. **Entramado Store & Forward:** Recepción y almacenamiento completo en buffer 3D (`0% → 100%`) por router, verificación CRC y reenvío independiente.
3. **Conmutación de Paquetes X.25:** Circuito virtual con control de errores y flujo salto a salto (`ACK` / `REJ` y retransmisión local).
4. **Frame Relay (DLCI):** Conmutación rápida sin `ACK` intermedios; ante error FCS el switch descarta silenciosamente y los extremos recuperan.
5. **Conmutación de Celdas ATM:** Segmentación en celdas fijas de **53 bytes** (5B cabecera `VPI/VCI` + 48B carga) con conmutación determinista y multiplexación estadística.

## Cómo publicar en GitHub Pages desde `main`

No requiere compilar ni instalar dependencias (`npm` no es necesario):

1. Sube todos los archivos de esta carpeta a la rama `main` de tu repositorio en GitHub.
2. Ve a **Settings → Pages** en tu repositorio.
3. En **Source**, selecciona **Deploy from a branch**.
4. Elige la rama **`main`** y la carpeta **`/ (root)`**, luego haz clic en **Save**.
5. En ~1 minuto tu simulador estará en línea en `https://<tu-usuario>.github.io/<tu-repo>/`.

## Probar en local

Como utiliza ES Modules (`type="module"`), ábrelo con cualquier servidor estático local, por ejemplo:

```bash
python -m http.server 8080
```

Y abre `http://localhost:8080`.
