//! Matrices genéricas en orden por filas: el elemento `(i, j)` se almacena en
//! `data[i * columns + j]`, el mismo recorrido por filas enseñado en Programación 1.

use std::fmt;
use std::ops::{Add, Mul, Sub};

use crate::math::rng::Rng;

/// Matriz de `rows × columns` con elementos de tipo `T`.
///
/// Las operaciones comprueban las dimensiones con aserciones: un error de
/// dimensión detiene el programa en lugar de producir un resultado incorrecto
/// silencioso.
pub struct Matrix<T> {
    rows: usize,
    columns: usize,
    data: Vec<T>,
}

impl<T> Matrix<T> {
    /// Crea una matriz de `rows × columns` a partir de `data` en orden por filas.
    pub fn new(rows: usize, columns: usize, data: Vec<T>) -> Self {
        assert_eq!(
            rows * columns,
            data.len(),
            "The number of elements does not match the dimensions"
        );
        Matrix { rows, columns, data }
    }

    /// Número de filas.
    pub fn rows(&self) -> usize {
        self.rows
    }

    /// Número de columnas.
    pub fn columns(&self) -> usize {
        self.columns
    }

    /// Referencia al elemento `(row, column)`.  O(1).
    pub fn get(&self, row: usize, column: usize) -> &T {
        assert!(row < self.rows, "Row index out of bounds");
        assert!(column < self.columns, "Column index out of bounds");
        &self.data[row * self.columns + column]
    }

    /// Reemplaza el elemento `(row, column)` por `value`.  O(1).
    pub fn set(&mut self, row: usize, column: usize, value: T) {
        assert!(row < self.rows, "Row index out of bounds");
        assert!(column < self.columns, "Column index out of bounds");
        self.data[row * self.columns + column] = value;
    }
}

impl<T: Copy> Matrix<T> {
    /// Devuelve la transpuesta: `Bⱼᵢ = Aᵢⱼ`.  O(m·n).
    pub fn transpose(&self) -> Matrix<T> {
        let mut data = Vec::with_capacity(self.data.len());
        for i in 0..self.columns {
            for j in 0..self.rows {
                data.push(self.data[j * self.columns + i]);
            }
        }
        Matrix::new(self.columns, self.rows, data)
    }

    /// Aplica `f` a cada elemento y devuelve una nueva matriz.  O(m·n).
    pub fn map<F>(&self, f: F) -> Matrix<T>
    where
        F: Fn(T) -> T,
    {
        Matrix::new(self.rows, self.columns, self.data.iter().map(|v| f(*v)).collect())
    }
}

impl<T: fmt::Display + Copy> fmt::Display for Matrix<T> {
    /// Imprime la matriz fila por fila: `[1, 2, 3]`.
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        for row in 0..self.rows {
            let valores: Vec<String> =
                (0..self.columns).map(|c| format!("{}", self.get(row, c))).collect();
            writeln!(f, "[{}]", valores.join(", "))?;
        }
        Ok(())
    }
}

impl<T> Matrix<T>
where
    T: Add<Output = T> + Copy,
{
    /// Suma elemento a elemento: `C = A + B`.  O(m·n).
    pub fn add(&self, other: &Matrix<T>) -> Matrix<T> {
        assert_eq!(self.rows, other.rows, "Different number of rows");
        assert_eq!(self.columns, other.columns, "Different number of columns");
        Matrix::new(
            self.rows,
            self.columns,
            self.data.iter().zip(&other.data).map(|(a, b)| *a + *b).collect(),
        )
    }

    /// Suma a cada fila el vector fila `bias` (1 × n): operación `z = x·W + b`.  O(m·n).
    pub fn add_bias(&self, bias: &Matrix<T>) -> Matrix<T> {
        assert_eq!(bias.rows, 1, "Bias must have one row");
        assert_eq!(bias.columns, self.columns, "Incompatible dimensions");
        let mut data = Vec::with_capacity(self.data.len());
        for i in 0..self.rows {
            for j in 0..self.columns {
                data.push(self.data[i * self.columns + j] + bias.data[j]);
            }
        }
        Matrix::new(self.rows, self.columns, data)
    }
}

impl<T> Matrix<T>
where
    T: Sub<Output = T> + Copy,
{
    /// Resta elemento a elemento: `C = A − B`.  O(m·n).
    pub fn sub(&self, other: &Matrix<T>) -> Matrix<T> {
        assert_eq!(self.rows, other.rows, "Different number of rows");
        assert_eq!(self.columns, other.columns, "Different number of columns");
        Matrix::new(
            self.rows,
            self.columns,
            self.data.iter().zip(&other.data).map(|(a, b)| *a - *b).collect(),
        )
    }
}

impl<T> Matrix<T>
where
    T: Mul<Output = T> + Copy,
{
    /// Multiplicación por escalar: `Cᵢⱼ = k·Aᵢⱼ`.  O(m·n).
    pub fn multiply_scalar(&self, escalar: T) -> Matrix<T> {
        Matrix::new(self.rows, self.columns, self.data.iter().map(|v| escalar * *v).collect())
    }

    /// Producto elemento a elemento (Hadamard): `Cᵢⱼ = Aᵢⱼ·Bᵢⱼ`.  O(m·n).
    pub fn multiply_elementwise(&self, other: &Matrix<T>) -> Matrix<T> {
        assert_eq!(self.rows, other.rows, "Different number of rows");
        assert_eq!(self.columns, other.columns, "Different number of columns");
        Matrix::new(
            self.rows,
            self.columns,
            self.data.iter().zip(&other.data).map(|(a, b)| *a * *b).collect(),
        )
    }
}

impl<T> Matrix<T>
where
    T: Mul<Output = T> + Add<Output = T> + Default + Copy,
{
    /// Multiplicación matricial: `Cᵢⱼ = Σₖ Aᵢₖ·Bₖⱼ`.  O(m·n·p).
    pub fn multiply(&self, other: &Matrix<T>) -> Matrix<T> {
        assert_eq!(
            self.columns, other.rows,
            "Columns of the first matrix must equal rows of the second matrix"
        );
        let mut data = Vec::with_capacity(self.rows * other.columns);
        for i in 0..self.rows {
            for k in 0..other.columns {
                let mut sum = T::default();
                for j in 0..self.columns {
                    sum = sum + self.data[i * self.columns + j] * other.data[j * other.columns + k];
                }
                data.push(sum);
            }
        }
        Matrix::new(self.rows, other.columns, data)
    }
}

impl<T> Matrix<T>
where
    T: From<u8> + Copy,
{
    /// Matriz de `rows × columns` inicializada en ceros.
    pub fn zeros(rows: usize, columns: usize) -> Matrix<T> {
        Matrix::new(rows, columns, vec![T::from(0); rows * columns])
    }
}

impl Matrix<f32> {
    /// Matriz de `rows × columns` con valores uniformes en `(−1, 1)` generados
    /// con el PRNG interno [`Rng`] y la semilla `seed` (reproducible, sin crate `rand`).
    pub fn random(rows: usize, columns: usize, seed: u64) -> Matrix<f32> {
        let mut rng = Rng::new(seed);
        Matrix::new(rows, columns, (0..rows * columns).map(|_| rng.uniform(-1.0, 1.0)).collect())
    }
}
