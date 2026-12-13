def somaDeDois(nums, alvo):
    vistos = {}
    for i, x in enumerate(nums):
        if alvo - x in vistos:
            return [vistos[alvo - x], i]
        vistos[x] = i
    return []
