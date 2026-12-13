---
type: lesson
id: 01KE70EHG094JN50AZ7EF00WNY
course: 01KE70EHG0X3WHJZ2BTNA36QS1
title: "Branches e merge"
---
Uma branch é uma linha de trabalho independente. `git merge` junta duas linhas.

```bash
git switch -c nova-ideia
git switch main
git merge nova-ideia
```

## Atividades

```quiz
id: q-git-branch-1
question: Como criar uma branch e já ir para ela?
options: [git branch -d, git switch -c nome, git merge nome]
answer: 1
explanation: "`-c` cria a branch."
```

```quiz
id: q-git-branch-2
question: "Um conflito de merge acontece quando…"
options: [As duas branches mudam as mesmas linhas, Há muitos commits, A branch é antiga]
answer: 0
explanation: O Git não sabe qual versão manter.
```
