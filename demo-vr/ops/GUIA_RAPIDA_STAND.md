# Guía rápida de stand — Red Neuronal en Rust (Proy-35)

Kit: **portátil Ubuntu + Meta Quest 3 por cable USB + TV por HDMI**.  
Todo corre en el portátil. No hace falta internet.

---

## 1. Encendido, en este orden exacto

| # | Paso | Qué debe pasar |
|---|------|----------------|
| 1 | Enchufa el portátil a la corriente | La batería no baja a mitad de la feria |
| 2 | Conecta el **HDMI** del portátil a la TV | La TV muestra la pantalla del portátil |
| 3 | Enciende el **visor** y ponlo | El visor arranca solo |
| 4 | Conecta el cable **USB-C** del visor al portátil | Al ponerte el visor sale el aviso de depuración: **acepta** |
| 5 | Abre una terminal en la carpeta del proyecto | Estás en `Redes-Neuronales-Rust` |
| 6 | Ejecuta `./demo-vr/ops/doctor_feria.sh` | Todo en **[ OK ]**. Si hay **[FAIL]**, usa la sección 3 |
| 7 | Ejecuta `./demo-vr/ops/lanzar_tv.sh` | Sale el menú de 4 opciones |
| 8 | Opción **1** → monitor en la TV | La TV muestra el monitor de la red |
| 9 | Opción **2** → vista del visor en el PC | El público ve lo mismo que tú en el visor |
| 10 | Opción **3** → abre `vr.html` en el visor | El visor entra en la demo de VR |

**Regla de oro:** primero el servidor (`./demo-vr/start_feria.sh`), después el menú.

---

## 2. Durante la feria

- El menú se puede abrir siempre con `./demo-vr/ops/lanzar_tv.sh`.
- Para cerrar la vista del visor: cierra la ventana **o** pulsa `Ctrl+C` en la terminal. El sensor del visor se restaura solo.
- Antes de cada tanda de 5 personas: mira la batería en el doctor (debe estar sobre **50 %**).
- Si el público se acerca mucho a la TV, baja el brillo de la TV, no del monitor.

---

## 3. Los 5 arreglos de 10 segundos

| Síntoma | Arreglo |
|---------|---------|
| **1. La vista del visor sale en negro (scrcpy)** | Cierra la ventana de scrcpy. Vuelve a la opción **2** del menú. Si sigue negro, desconecta y reconecta el cable USB-C. |
| **2. El visor no aparece (cable flojo)** | Mueve el cable USB-C en los dos extremos. Usa otro cable si lo tienes. Desbloquea el visor y acepta el aviso de depuración. |
| **3. El navegador del visor dice sin conexión** | No uses la red del visor. Usa la opción **3** del menú: abre `vr.html` por USB. Luego pulsa recargar en el navegador del visor. |
| **4. Batería baja del visor** | Conecta el visor a la corriente por USB-C mientras corre el demo. El cable de datos va al portátil; el cargador va a la pared. Si no hay enchufe, baja el brillo del visor. |
| **5. El control del visor no responde (dormido)** | Pulsa cualquier botón del control. Si no despierta, saca y vuelve a poner la pila. Mientras tanto usa la opción **2** y mueve la demo desde el PC. |

Frase para el público mientras arreglas: *"Un segundo, que el visor está pensando. La red neuronal también necesita despertar."*

---

## 4. Frases para el público (TV)

- "No es una caja negra: cada línea azul es un peso que el programa aprendió solo."
- "El error baja de 0.25 a 0.0001. Eso es aprender."
- "Empieza sin saber nada. En 10 000 vueltas acierta el 100 % del XOR."
- "Con las vocales acierta 244 de 250 casos nuevos que nunca vio."

---

## 5. Números del proyecto (para responder)

| Dato | Valor real |
|------|------------|
| Pruebas automáticas | 52 |
| Dependencias externas | 0 |
| Red de vocales | 25 → 10 → 5 (315 parámetros) |
| Acierto en vocales (test) | 97.6 % (244/250) |
| XOR multicapa 2-4-1 | error 0.000132, acierto 100 % |
| Inferencia de vocales | 531 ns por caso |

---

## 6. Revisión del kit físico (antes de salir)

- [ ] Portátil cargado y cargador en la mochila
- [ ] Cable HDMI (y adaptador si la TV solo tiene HDMI chico)
- [ ] Cable USB-C de datos (no solo de carga)
- [ ] Visor cargado al 100 % y control con pila buena
- [ ] Esta guía impresa y el menú probado una vez en casa
