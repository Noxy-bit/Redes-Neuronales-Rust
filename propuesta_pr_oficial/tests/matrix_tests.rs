//! Pruebas del módulo `math` (Fase 1 del documento de arquitectura):
//! cada componente se valida antes de construir el siguiente.

use neural_network::math::matrix::Matrix;
use neural_network::math::rng::Rng;
use neural_network::math::vector::Vector;

fn m2x3() -> Matrix<f32> {
    Matrix::new(2, 3, vec![1.0, 2.0, 3.0, 4.0, 5.0, 6.0])
}

#[test]
fn crear_y_acceder() {
    let m = m2x3();
    assert_eq!(m.rows(), 2);
    assert_eq!(m.columns(), 3);
    assert_eq!(*m.get(0, 0), 1.0);
    assert_eq!(*m.get(1, 2), 6.0);
}

#[test]
fn modificar_elemento() {
    let mut m = m2x3();
    m.set(1, 0, 9.5);
    assert_eq!(*m.get(1, 0), 9.5);
}

#[test]
#[should_panic(expected = "does not match the dimensions")]
fn crear_con_dimensiones_inconsistentes() {
    let _ = Matrix::new(2, 2, vec![1.0, 2.0, 3.0]);
}

#[test]
#[should_panic(expected = "Row index out of bounds")]
fn acceso_fuera_de_rango() {
    let _ = m2x3().get(2, 0);
}

#[test]
fn matriz_de_ceros() {
    let z = Matrix::<f32>::zeros(2, 2);
    assert_eq!(*z.get(0, 0), 0.0);
    assert_eq!(*z.get(1, 1), 0.0);
}

#[test]
fn suma_y_resta() {
    let a = m2x3();
    let b = Matrix::new(2, 3, vec![1.0; 6]);
    let s = a.add(&b);
    assert_eq!(*s.get(0, 0), 2.0);
    assert_eq!(*s.get(1, 2), 7.0);
    let r = a.sub(&b);
    assert_eq!(*r.get(0, 0), 0.0);
    assert_eq!(*r.get(1, 2), 5.0);
}

#[test]
#[should_panic(expected = "Different number of rows")]
fn suma_con_dimensiones_distintas() {
    let _ = m2x3().add(&Matrix::new(3, 2, vec![1.0; 6]));
}

#[test]
fn multiplicacion_matricial() {
    // [1 2 3]   [7  8]     [58  64]
    // [4 5 6] × [9 10]  =  [139 154]
    //           [11 12]
    let a = m2x3();
    let b = Matrix::new(3, 2, vec![7.0, 8.0, 9.0, 10.0, 11.0, 12.0]);
    let c = a.multiply(&b);
    assert_eq!(c.rows(), 2);
    assert_eq!(c.columns(), 2);
    assert_eq!(*c.get(0, 0), 58.0);
    assert_eq!(*c.get(0, 1), 64.0);
    assert_eq!(*c.get(1, 0), 139.0);
    assert_eq!(*c.get(1, 1), 154.0);
}

#[test]
#[should_panic(expected = "Columns of the first matrix")]
fn multiplicacion_incompatible() {
    let _ = m2x3().multiply(&m2x3());
}

#[test]
fn escalar_y_elemento_a_elemento() {
    let a = Matrix::new(1, 2, vec![2.0, 3.0]);
    let e = a.multiply_scalar(4.0);
    assert_eq!(*e.get(0, 1), 12.0);
    let h = a.multiply_elementwise(&a);
    assert_eq!(*h.get(0, 0), 4.0);
    assert_eq!(*h.get(0, 1), 9.0);
}

#[test]
fn transpuesta() {
    let t = m2x3().transpose();
    assert_eq!(t.rows(), 3);
    assert_eq!(t.columns(), 2);
    assert_eq!(*t.get(2, 1), 6.0);
    // Propiedad: la transpuesta de la transpuesta es la matriz original.
    let tt = t.transpose();
    assert_eq!(*tt.get(0, 2), 3.0);
    assert_eq!(*tt.get(1, 0), 4.0);
}

#[test]
fn suma_de_bias_por_filas() {
    let x = Matrix::new(2, 2, vec![1.0, 2.0, 3.0, 4.0]);
    let b = Matrix::new(1, 2, vec![10.0, 20.0]);
    let z = x.add_bias(&b);
    assert_eq!(*z.get(0, 0), 11.0);
    assert_eq!(*z.get(1, 1), 24.0);
}

#[test]
fn map_aplica_funcion() {
    let m = Matrix::new(1, 2, vec![-1.0, 2.0]);
    let r = m.map(|v| if v > 0.0 { v } else { 0.0 });
    assert_eq!(*r.get(0, 0), 0.0);
    assert_eq!(*r.get(0, 1), 2.0);
}

#[test]
fn random_determinista_y_en_rango() {
    let a = Matrix::<f32>::random(3, 4, 42);
    let b = Matrix::<f32>::random(3, 4, 42);
    let c = Matrix::<f32>::random(3, 4, 7);
    for i in 0..3 {
        for j in 0..4 {
            let v = *a.get(i, j);
            assert!((-1.0..1.0).contains(&v));
            assert_eq!(v, *b.get(i, j), "la misma semilla debe repetir la secuencia");
            assert_ne!(v, *c.get(i, j), "otra semilla debe producir otra matriz");
        }
    }
}

#[test]
fn rng_periodo_y_uniformidad() {
    let mut rng = Rng::new(42);
    let mut minimo = 1.0_f32;
    let mut maximo = 0.0_f32;
    for _ in 0..10_000 {
        let v = rng.next_f32();
        minimo = minimo.min(v);
        maximo = maximo.max(v);
    }
    assert!(minimo >= 0.0 && maximo < 1.0);
    assert!(maximo - minimo > 0.9, "la secuencia debe cubrir el intervalo [0, 1)");
}

#[test]
fn vector_operaciones_basicas() {
    let a = Vector::new(vec![1.0, 2.0, 3.0]);
    let b = Vector::new(vec![4.0, 5.0, 6.0]);
    assert_eq!(a.len(), 3);
    assert!(!a.is_empty());
    assert_eq!(a.dot(&b), 32.0);
    assert_eq!(*a.add(&b).get(1), 7.0);
    assert_eq!(*b.sub(&a).get(2), 3.0);
    assert_eq!(*a.multiply_scalar(2.0).get(0), 2.0);
    assert_eq!(*a.map(|v| v * v).get(2), 9.0);
    let mut c = Vector::new(vec![1.0, 2.0, 3.0]);
    c.set(0, 8.0);
    assert_eq!(*c.get(0), 8.0);
}

#[test]
fn vector_zeros_y_random() {
    let z = Vector::<f32>::zeros(4);
    assert_eq!(z.len(), 4);
    assert_eq!(*z.get(3), 0.0);
    let r1 = Vector::<f32>::random(5, 42);
    let r2 = Vector::<f32>::random(5, 42);
    assert_eq!(r1.as_slice(), r2.as_slice());
    for v in r1.as_slice() {
        assert!((-1.0..1.0).contains(v));
    }
}

#[test]
#[should_panic(expected = "Vector dimensions must match")]
fn producto_punto_dimensiones_distintas() {
    let _ = Vector::new(vec![1.0]).dot(&Vector::new(vec![1.0, 2.0]));
}
