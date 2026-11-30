//! Vectores genéricos de una dimensión: entradas, salidas, pesos, bias y gradientes.

use std::ops::{Add, Mul, Sub};

use crate::math::rng::Rng;

/// Vector de `n` elementos de tipo `T` almacenados de forma contigua.
#[derive(Debug, Clone)]
pub struct Vector<T> {
    data: Vec<T>,
}

impl<T> Vector<T> {
    /// Crea un vector a partir de sus elementos.
    pub fn new(data: Vec<T>) -> Self {
        Self { data }
    }

    /// Número de elementos del vector.
    pub fn len(&self) -> usize {
        self.data.len()
    }

    /// `true` si el vector no contiene elementos.
    pub fn is_empty(&self) -> bool {
        self.data.is_empty()
    }

    /// Rebanada inmutable de los elementos.
    pub fn as_slice(&self) -> &[T] {
        &self.data
    }

    /// Rebanada mutable: el entrenamiento actualiza los pesos in situ.
    pub fn as_mut_slice(&mut self) -> &mut [T] {
        &mut self.data
    }

    /// Referencia al elemento en la posición `index`.  O(1).
    pub fn get(&self, index: usize) -> &T {
        &self.data[index]
    }

    /// Reemplaza el elemento en la posición `index` por `value`.  O(1).
    pub fn set(&mut self, index: usize, value: T) {
        self.data[index] = value;
    }
}

impl<T: Copy + Default> Vector<T> {
    /// Vector de `size` elementos inicializados en cero.
    pub fn zeros(size: usize) -> Self {
        Self {
            data: vec![T::default(); size],
        }
    }
}

impl<T: Copy + Add<Output = T>> Vector<T> {
    /// Suma elemento a elemento: `cᵢ = aᵢ + bᵢ`.  O(n).
    pub fn add(&self, other: &Vector<T>) -> Vector<T> {
        assert_eq!(self.len(), other.len(), "Vector dimensions must match");
        Vector::new(self.data.iter().zip(&other.data).map(|(a, b)| *a + *b).collect())
    }
}

impl<T: Copy + Sub<Output = T>> Vector<T> {
    /// Resta elemento a elemento: `cᵢ = aᵢ − bᵢ`.  O(n).
    pub fn sub(&self, other: &Vector<T>) -> Vector<T> {
        assert_eq!(self.len(), other.len(), "Vector dimensions must match");
        Vector::new(self.data.iter().zip(&other.data).map(|(a, b)| *a - *b).collect())
    }
}

impl<T: Copy + Mul<Output = T>> Vector<T> {
    /// Multiplicación por escalar: `cᵢ = k·aᵢ`.  O(n).
    pub fn multiply_scalar(&self, scalar: T) -> Vector<T> {
        Vector::new(self.data.iter().map(|v| *v * scalar).collect())
    }
}

impl<T> Vector<T>
where
    T: Copy + Default + Add<Output = T> + Mul<Output = T>,
{
    /// Producto punto: `x·w = Σᵢ xᵢ·wᵢ`.  O(n).
    pub fn dot(&self, other: &Vector<T>) -> T {
        assert_eq!(self.len(), other.len(), "Vector dimensions must match");
        self.data.iter().zip(&other.data).fold(T::default(), |acc, (a, b)| acc + *a * *b)
    }
}

impl<T: Copy> Vector<T> {
    /// Aplica `function` a cada elemento y devuelve un nuevo vector.  O(n).
    pub fn map<F>(&self, mut function: F) -> Vector<T>
    where
        F: FnMut(T) -> T,
    {
        Vector::new(self.data.iter().map(|v| function(*v)).collect())
    }
}

impl Vector<f32> {
    /// Vector de `size` valores uniformes en `(−1, 1)` generados con el PRNG
    /// interno [`Rng`] y la semilla `seed` (reproducible, sin crate `rand`).
    pub fn random(size: usize, seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        Self::new((0..size).map(|_| rng.uniform(-1.0, 1.0)).collect())
    }
}
