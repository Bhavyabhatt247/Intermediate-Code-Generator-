# 🔧 Intermediate Code Generator

A web‑based educational tool that parses arithmetic expressions, builds an annotated syntax tree, and generates **three‑address code (TAC)** and **quadruple tables** – a key step in compiler design.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6-F7DF1E?logo=javascript&logoColor=black)
![Compiler](https://img.shields.io/badge/Compiler-Design-007AFF)

---

## ✨ Features

- **Lexical Analysis** – Tokenises input expressions (identifiers, numbers, operators, parentheses)
- **Recursive Descent Parser** – Handles `+`, `-`, `*`, `/`, `**` (exponentiation) and assignment `=`
- **Annotated Parse Tree** – Visualises the tree with SVG, including temporary variable annotations (`t1`, `t2`...)
- **Three‑Address Code (TAC)** – Generates linear TAC (e.g., `t1 = p + q`)
- **Quadruple Table** – Displays `(op, arg1, arg2, result)` format
- **Real‑time Feedback** – Syntax checking and error reporting
- **Responsive SVG** – Automatically scales and arranges the parse tree

---

## 🧰 Tech Stack

| Layer      | Technology                         |
|------------|------------------------------------|
| Frontend   | HTML5, CSS3, JavaScript (ES6)      |
| Visualisation | SVG (dynamic tree drawing)      |
| Parsing    | Recursive Descent (hand‑written)   |
| Styling    | Custom CSS with Apple‑inspired colours |

---
