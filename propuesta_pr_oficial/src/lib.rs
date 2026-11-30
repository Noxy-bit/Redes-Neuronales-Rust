//! Red neuronal construida desde cero en Rust puro (sin librerías externas).
//!
//! El núcleo se organiza con dependencias en un solo sentido:
//! `math` (vectores y matrices) → `neural` (neurona, capa, red y activaciones)
//! → `learning` (pérdida, gradientes y descenso de gradiente). El módulo
//! `experiments` prepara los datos de cada demostración: el núcleo nunca sabe
//! qué experimento se está ejecutando, por lo que la misma red sirve para
//! vocales, XOR, números o cualquier experimento nuevo.

pub mod experiments;
pub mod learning;
pub mod math;
pub mod neural;
