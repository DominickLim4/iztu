def mediana(a, b):
    xs = sorted(a + b)
    n = len(xs)
    meio = n // 2
    if n % 2 == 1:
        return xs[meio]
    return (xs[meio - 1] + xs[meio]) / 2
