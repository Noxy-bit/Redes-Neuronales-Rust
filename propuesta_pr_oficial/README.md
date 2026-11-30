# Red neuronal desde cero en Rust

Una red neuronal artificial implementada completamente desde cero en Rust,
**sin ninguna dependencia externa**: solo la biblioteca estándar. El objetivo es
educativo: entender cómo aprende una red neuronal implementando cada operación
matemática directamente, sin ocultarlas detrás de frameworks de Machine Learning.

## ¿Por qué Rust?

- **Seguridad de memoria** sin recolector de basura: los errores de manejo de memoria se detectan en compilación.
- **Rendimiento** comparable a C/C++, ideal para operaciones matemáticas intensivas.
- **Tipado fuerte**: las dimensiones de vectores y matrices se validan de forma explícita.

## Estructura del proyecto

```
ia-desde-cero/
├── src/
│   ├── lib.rs                 ← núcleo reutilizable (biblioteca)
│   ├── main.rs                ← CLI: selecciona el experimento
│   ├── math/                  ← Fase 1: matemática base
│   │   ├── vector.rs          ← Vector<T>: suma, producto punto, map, random
│   │   ├── matrix.rs          ← Matrix<T>: multiplicación, transpuesta, add_bias, random
│   │   └── rng.rs             ← PRNG xorshift32 propio (reemplaza al crate rand)
│   ├── neural/                ← Fases 2-3, 6-7: la red
│   │   ├── neuron.rs          ← Neuron: z = x·w + b
│   │   ├── activation.rs      ← Sigmoid y ReLU con sus derivadas
│   │   ├── layer.rs           ← Layer: conjunto de neuronas
│   │   └── network.rs         ← Network: capas encadenadas (forward)
│   ├── learning/              ← Fases 4-5: el aprendizaje
│   │   ├── loss.rs            ← MSE y su derivada ∂E/∂ŷ = 2(ŷ−y)/n
│   │   ├── gradient.rs        ← Gradientes: ∂E/∂wᵢ = δ·xᵢ, ∂E/∂b = δ
│   │   └── optimizer.rs       ← Descenso de gradiente: w′ = w − α·∇E
│   └── experiments/           ← Fases 5, 8-10: las demostraciones
│       ├── linear.rs          ← Aprender y = 2x
│       ├── true_false.rs      ← Clasificar 0 (falso) y 1 (verdadero) con Sigmoid
│       └── vowels.rs          ← Reconocer vocales A·E·I·O·U en matrices 5×5
└── tests/
    ├── matrix_tests.rs        ← 17 pruebas de Vector, Matrix y Rng
    └── neural_tests.rs        ← 13 pruebas del núcleo neuronal + convergencia real
```

**Regla de separación núcleo/experimentos:** los módulos `math`, `neural` y
`learning` forman el núcleo reutilizable y no saben qué experimento se ejecuta;
`experiments` prepara los datos de entrada y las etiquetas. El mismo núcleo
sirve para vocales, XOR, números o cualquier experimento nuevo.

## Uso

```bash
cargo build --release        # compila el motor optimizado
cargo test                   # ejecuta las 30 pruebas unitarias y de integración
cargo run --release lineal    # experimento y = 2x (1151 épocas hasta meta)
cargo run --release booleano  # clasificación 0/1 con Sigmoid
cargo run --release vocal     # vocales: muestra el progreso cada 25 épocas
cargo run --release vocal E   # entrena y muestra el detalle del patrón E
```

## Experimentos

### 1. Regresión lineal `y = 2x` (`lineal`)

Una neurona sin activación ajusta su peso y bias por descenso de gradiente hasta
alcanzar el MSE meta `1e-12`: converge en 1151 épocas con peso final ≈ 2.0.

### 2. Clasificación booleana (`booleano`)

Una neurona con Sigmoid aprende que la entrada `0` es falsa y `1` verdadera;
tras 250 épocas predice verdadero con confianza ≈ 0.93.

### 3. Reconocimiento de vocales (`vocal`)

Una capa de 5 neuronas (una por vocal) recibe los 25 píxeles de una matriz 5×5.
Las salidas pasan por softmax (probabilidades que suman 1) y el error
`p − y` (derivada de entropía cruzada con softmax) ajusta los pesos. Tras 500
épocas reconoce las cinco vocales con confianzas entre 99.0 % y 99.4 %.

## Decisiones de diseño

- **Cero dependencias externas.** El crate `rand` se reemplazó por un generador
  pseudoaleatorio xorshift32 propio (`math::rng`) de 30 líneas, determinista y
  con semilla explícita: `Matrix::random(filas, columnas, semilla)` y
  `Vector::random(tamaño, semilla)` son reproducibles y auditables.
- **Full-batch gradient descent:** los gradientes se acumulan sobre todas las
  muestras antes de cada actualización.
- **Softmax estable:** se resta el máximo logit antes de exponentiar para evitar
  desbordamiento numérico.
- **Verificación por pruebas:** `tests/` valida cada componente antes de
  construir el siguiente (Matrix → Neuron → Layer → Network), incluyendo la
  convergencia real de los tres experimentos.

## Verificación

```bash
cargo build --release    # 0 advertencias
cargo clippy --all-targets   # 0 advertencias
cargo test               # 30 pruebas en verde
```
