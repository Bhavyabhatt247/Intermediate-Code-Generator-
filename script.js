// ========================
// PARSER AND AST NODE
// ========================

class ParseNode {
    constructor(label, expr = "", children = []) {
        this.label = label;
        this.expr = expr;
        this.children = children;
        this.temp_var = "";
        this.is_op_node = false;
    }
}

// ========================f
// RECURSIVE DESCENT PARSER
// ========================

class Parser {
    constructor(tokens, pipeline) {
        this.tokens = tokens;
        this.pos = 0;
        this.pipeline = pipeline;
    }

    currentToken() {
        return this.pos < this.tokens.length ? this.tokens[this.pos] : null;
    }

    consume() {
        const token = this.currentToken();
        if (token === null) throw new SyntaxError("Unexpected end of input");
        this.pos++;
        return token;
    }

    parse() {
        if (this.tokens.length >= 2 && this.tokens[1] === '=') {
            const idTok = this.consume();
            this.consume();
            const eNode = this.parseE();
            if (this.pos !== this.tokens.length) {
                throw new SyntaxError("Extra tokens after expression");
            }
            return new ParseNode("S", `${idTok}=${eNode.expr}`, [
                new ParseNode(`id.lexval=${idTok}`, idTok),
                new ParseNode("=", "="),
                eNode
            ]);
        } else {
            const eNode = this.parseE();
            if (this.pos !== this.tokens.length) {
                throw new SyntaxError("Extra tokens after expression");
            }
            return eNode;
        }
    }

    parseE() {
        let left = this.parseT();
        while (this.currentToken() === '+' || this.currentToken() === '-') {
            const op = this.consume();
            const right = this.parseT();
            const expr = `${left.expr}${op}${right.expr}`;
            const node = new ParseNode(`E.val=${expr}`, expr, [left, new ParseNode(op, op), right]);
            node.temp_var = `t${this.pipeline.tempCount++}`;
            node.is_op_node = true;
            left = node;
        }
        if (!left.label.startsWith("E.val")) {
            const wrapper = new ParseNode(`E.val=${left.expr}`, left.expr, [left]);
            wrapper.temp_var = left.temp_var || "";
            left = wrapper;
        }
        return left;
    }

    parseT() {
        let left = this.parseF();
        while (this.currentToken() === '*' || this.currentToken() === '/') {
            const op = this.consume();
            const right = this.parseF();
            const expr = `${left.expr}${op}${right.expr}`;
            const node = new ParseNode(`T.val=${expr}`, expr, [left, new ParseNode(op, op), right]);
            node.temp_var = `t${this.pipeline.tempCount++}`;
            node.is_op_node = true;
            left = node;
        }
        if (!left.label.startsWith("T.val")) {
            const wrapper = new ParseNode(`T.val=${left.expr}`, left.expr, [left]);
            wrapper.temp_var = left.temp_var || "";
            left = wrapper;
        }
        return left;
    }

    parseF() {
        let left = this.parseBase();
        const tok = this.currentToken();
        if (tok === '**' || tok === '^') {
            const op = this.consume();
            const right = this.parseF();
            const expr = `${left.expr}${op}${right.expr}`;
            const node = new ParseNode(`F.val=${expr}`, expr, [left, new ParseNode(op, op), right]);
            node.temp_var = `t${this.pipeline.tempCount++}`;
            node.is_op_node = true;
            return node;
        }
        return left;
    }

    parseBase() {
        const tok = this.consume();
        if (tok === '(') {
            const eNode = this.parseE();
            if (this.currentToken() !== ')') {
                throw new SyntaxError("Missing closing parenthesis");
            }
            this.consume();
            return new ParseNode(`F.val=${eNode.expr}`, eNode.expr, [
                new ParseNode("(", "("),
                eNode,
                new ParseNode(")", ")")
            ]);
        }
        if (/^\d+$/.test(tok)) {
            return new ParseNode(`F.val=${tok}`, tok, [
                new ParseNode(`digit.lexval=${tok}`, tok)
            ]);
        }
        if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(tok)) {
            return new ParseNode(`F.val=${tok}`, tok, [
                new ParseNode(`id.lexval=${tok}`, tok)
            ]);
        }
        throw new SyntaxError(`Invalid token: ${tok}`);
    }
}

// ========================
// COMPILER PIPELINE
// ========================

class CompilerPipeline {
    constructor() {
        this.tempCount = 1;
        this.tacList = [];
        this.quadruples = [];
    }

    tokenize(expression) {
        const originalNoSpaces = expression.replace(/\s+/g, '');
        const pattern = /[A-Za-z_][A-Za-z0-9_]*|\d+|\*\*|==|>=|<=|[+\-*/^=()><]/g;
        const tokens = expression.match(pattern) || [];
        const reconstructed = tokens.join('');
        if (reconstructed !== originalNoSpaces) {
            for (let i = 0; i < originalNoSpaces.length; i++) {
                if (i >= reconstructed.length || originalNoSpaces[i] !== reconstructed[i]) {
                    throw new SyntaxError(`Invalid character: '${originalNoSpaces[i]}'`);
                }
            }
            throw new SyntaxError("Invalid characters in expression");
        }
        return tokens;
    }

    buildAnnotatedTree(expression) {
        const tokens = this.tokenize(expression);
        this.tempCount = 1;
        const parser = new Parser(tokens, this);
        return parser.parse();
    }

    _traverseICG(node) {
        if (!node) return;
        for (const child of node.children) {
            this._traverseICG(child);
        }
        if (node.is_op_node) {
            const res = node.temp_var;
            const leftNode = node.children[0];
            const rightNode = node.children[2];
            const left = leftNode.temp_var || leftNode.expr;
            const right = rightNode.temp_var || rightNode.expr;
            const op = node.children[1].expr;
            this.tacList.push(`${res} = ${left} ${op} ${right}`);
            this.quadruples.push([op, left, right, res]);
        }
        else if (node.label === "S" && node.children[1] && node.children[1].expr === "=") {
            const res = node.children[0].expr;
            const rightNode = node.children[2];
            const rightVal = rightNode.temp_var || rightNode.expr;
            this.tacList.push(`${res} = ${rightVal}`);
            this.quadruples.push(['=', rightVal, 'NULL', res]);
        }
    }

    runICGPhase(astRoot) {
        this.tacList = [];
        this.quadruples = [];
        if (!astRoot) return [[], []];
        this._traverseICG(astRoot);
        return [this.tacList, this.quadruples];
    }
}

// ========================
// GLOBAL STATE & UI HANDLERS
// ========================

let currentAST = null;
const pipeline = new CompilerPipeline();

function buildTree() {
    const expression = document.getElementById("expression").value;
    const statusEl = document.getElementById("status");
    const treeDiv = document.getElementById("tree");

    statusEl.innerText = "Building Tree...";
    statusEl.style.color = "#86868B";

    try {
        currentAST = pipeline.buildAnnotatedTree(expression);
        if (!currentAST) {
            statusEl.innerText = "Syntax Error";
            statusEl.style.color = "#FF3B30";
            return;
        }
        drawTreeSVG(currentAST);
        statusEl.innerText = "Tree Built. Ready for ICG.";
        statusEl.style.color = "#007AFF";
    } catch (err) {
        console.error(err);
        statusEl.innerText = `Syntax Error: ${err.message}`;
        statusEl.style.color = "#FF3B30";
        treeDiv.innerHTML = "";
    }
}

function generateICG() {
    const statusEl = document.getElementById("status");
    const tacPre = document.getElementById("tac");
    const quadTbody = document.querySelector("#quadTable tbody");

    if (!currentAST) {
        alert("Build the annotated tree first!");
        return;
    }

    try {
        const [tacList, quadruples] = pipeline.runICGPhase(currentAST);
        tacPre.innerText = tacList.length ? 
            "// ICG Phase Complete\n// Generated from Annotated Parse Tree\n\n" + tacList.join("\n") :
            "// No three-address code generated.";
        
        quadTbody.innerHTML = "";
        for (const quad of quadruples) {
            const row = quadTbody.insertRow();
            row.insertCell(0).innerText = quad[0];
            row.insertCell(1).innerText = quad[1];
            row.insertCell(2).innerText = quad[2];
            row.insertCell(3).innerText = quad[3];
        }
        statusEl.innerText = "ICG Generation Successful.";
        statusEl.style.color = "#34C759";
    } catch (err) {
        statusEl.innerText = `System Error: ${err.message}`;
        statusEl.style.color = "#FF3B30";
        tacPre.innerText = `Error:\n${err.message}`;
        quadTbody.innerHTML = "";
    }
}

// ========================
// IMPROVED SVG TREE DRAWING WITH CLEAR TEMP VARS
// ========================

function drawTreeSVG(root) {
    const container = document.getElementById("tree");
    container.innerHTML = "";

    if (!root) return;

    // --- 1. Assign coordinates with more vertical space for temp vars ---
    const leafSpacing = 200;
    const levelHeight = 120;  // Increased from 100 to accommodate two lines

    let leafCounter = 0;
    function assignCoords(node, depth) {
        if (!node.children || node.children.length === 0) {
            node.x = leafCounter * leafSpacing;
            node.y = depth * levelHeight;
            leafCounter++;
            return;
        }
        for (const child of node.children) {
            assignCoords(child, depth + 1);
        }
        const sumX = node.children.reduce((s, c) => s + c.x, 0);
        node.x = sumX / node.children.length;
        node.y = depth * levelHeight;
    }
    assignCoords(root, 0);

    // --- 2. Overlap resolution (same as before) ---
    function getSubtreeWidth(node) {
        let minX = node.x, maxX = node.x;
        function traverse(n) {
            minX = Math.min(minX, n.x);
            maxX = Math.max(maxX, n.x);
            if (n.children) n.children.forEach(traverse);
        }
        traverse(node);
        return maxX - minX;
    }

    function shiftSubtree(node, delta) {
        node.x += delta;
        if (node.children) {
            for (const child of node.children) shiftSubtree(child, delta);
        }
    }

    function resolveConflicts(node) {
        if (!node.children || node.children.length === 0) return;
        for (let i = 0; i < node.children.length - 1; i++) {
            const leftChild = node.children[i];
            const rightChild = node.children[i+1];
            const minGap = 60;
            const overlap = (leftChild.x + getSubtreeWidth(leftChild)/2 + minGap) - (rightChild.x - getSubtreeWidth(rightChild)/2);
            if (overlap > 0) {
                const shift = overlap / 2;
                shiftSubtree(rightChild, shift);
                shiftSubtree(leftChild, -shift);
            }
        }
        for (const child of node.children) resolveConflicts(child);
    }
    resolveConflicts(root);

    // --- 3. Bounding box ---
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    function computeBounds(node) {
        if (!node) return;
        minX = Math.min(minX, node.x);
        maxX = Math.max(maxX, node.x);
        minY = Math.min(minY, node.y);
        maxY = Math.max(maxY, node.y);
        if (node.children) node.children.forEach(computeBounds);
    }
    computeBounds(root);
    const padding = 60;
    const totalWidth = maxX - minX + padding * 2;
    const totalHeight = maxY - minY + padding * 2;

    // --- 4. Create SVG ---
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", totalHeight + 60);
    svg.setAttribute("viewBox", `${minX - padding} ${minY - padding} ${totalWidth} ${totalHeight + 80}`);
    svg.style.backgroundColor = "#FAFAFC";
    svg.style.borderRadius = "12px";
    svg.style.fontFamily = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

    // --- 5. Edges (bezier) ---
    function drawEdges(node) {
        if (!node.children) return;
        for (const child of node.children) {
            const startX = node.x;
            const startY = node.y + 25;   // bottom of node (rect height 50, half 25)
            const endX = child.x;
            const endY = child.y - 25;    // top of child node
            const cp1x = startX;
            const cp1y = startY + (endY - startY) * 0.3;
            const cp2x = endX;
            const cp2y = endY - (endY - startY) * 0.3;
            const path = document.createElementNS(svgNS, "path");
            path.setAttribute("d", `M ${startX} ${startY} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${endX} ${endY}`);
            path.setAttribute("stroke", "#A0A0B0");
            path.setAttribute("stroke-width", "2");
            path.setAttribute("fill", "none");
            path.setAttribute("stroke-linecap", "round");
            svg.appendChild(path);
            drawEdges(child);
        }
    }
    drawEdges(root);

    // --- 6. Drop shadow filter ---
    const defs = document.createElementNS(svgNS, "defs");
    const filter = document.createElementNS(svgNS, "filter");
    filter.setAttribute("id", "drop-shadow");
    filter.setAttribute("x", "-20%");
    filter.setAttribute("y", "-20%");
    filter.setAttribute("width", "140%");
    filter.setAttribute("height", "140%");
    const feDropShadow = document.createElementNS(svgNS, "feDropShadow");
    feDropShadow.setAttribute("dx", "2");
    feDropShadow.setAttribute("dy", "2");
    feDropShadow.setAttribute("stdDeviation", "3");
    feDropShadow.setAttribute("flood-color", "#000000");
    feDropShadow.setAttribute("flood-opacity", "0.15");
    filter.appendChild(feDropShadow);
    defs.appendChild(filter);
    svg.appendChild(defs);

    // --- 7. Draw nodes with larger temp vars and badge ---
    function drawNode(node) {
        // Determine colors
        let borderColor = "#007AFF";
        let textColor = "#1D1D1F";
        if (node.label.includes(".val") || node.label.includes(".lexval") || node.label === "S") {
            borderColor = "#22C55E";
            textColor = "#22C55E";
        } else if (node.is_op_node || ["+","-","*","/","**","^"].includes(node.label)) {
            borderColor = "#FF9500";
            textColor = "#FF9500";
        } else if (node.label === "=") {
            borderColor = "#AF52DE";
            textColor = "#AF52DE";
        }

        // Calculate rectangle size (wider to accommodate longer labels)
        const mainText = node.label;
        const tempText = node.temp_var ? `[${node.temp_var}]` : "";
        const mainFontSize = 13;
        const tempFontSize = 13;  // Increased from 11px to 13px
        // Estimate width: each character ~7px + padding
        let maxChars = mainText.length;
        if (tempText.length > maxChars) maxChars = tempText.length;
        const rectWidth = Math.max(80, maxChars * 7 + 30);
        const rectHeight = 50;  // Increased from 36 to 50 for two lines
        const mainYOffset = -8;   // shift main text up a bit
        const tempYOffset = 18;    // downward for temp var

        // Rectangle
        const rect = document.createElementNS(svgNS, "rect");
        rect.setAttribute("x", node.x - rectWidth / 2);
        rect.setAttribute("y", node.y - rectHeight / 2);
        rect.setAttribute("width", rectWidth);
        rect.setAttribute("height", rectHeight);
        rect.setAttribute("rx", "8");
        rect.setAttribute("ry", "8");
        rect.setAttribute("fill", "#FFFFFF");
        rect.setAttribute("stroke", borderColor);
        rect.setAttribute("stroke-width", "2");
        rect.setAttribute("filter", "url(#drop-shadow)");
        svg.appendChild(rect);

        // Main label
        const labelEl = document.createElementNS(svgNS, "text");
        labelEl.setAttribute("x", node.x);
        labelEl.setAttribute("y", node.y + mainYOffset);
        labelEl.setAttribute("text-anchor", "middle");
        labelEl.setAttribute("dominant-baseline", "middle");
        labelEl.setAttribute("font-size", mainFontSize);
        labelEl.setAttribute("font-weight", "bold");
        labelEl.setAttribute("fill", textColor);
        labelEl.textContent = mainText;
        svg.appendChild(labelEl);

        // Temporary variable with background badge for better visibility
        if (node.temp_var) {
            // Create a group for the temp badge
            const badgeGroup = document.createElementNS(svgNS, "g");
            
            // Measure temp text width (roughly 7px per char + padding)
            const tempWidth = tempText.length * 7 + 16;
            const tempHeight = 22;
            const badgeX = node.x - tempWidth / 2;
            const badgeY = node.y + tempYOffset - 10;
            
            // Badge background (light blue rounded rectangle)
            const badgeRect = document.createElementNS(svgNS, "rect");
            badgeRect.setAttribute("x", badgeX);
            badgeRect.setAttribute("y", badgeY);
            badgeRect.setAttribute("width", tempWidth);
            badgeRect.setAttribute("height", tempHeight);
            badgeRect.setAttribute("rx", "11");
            badgeRect.setAttribute("ry", "11");
            badgeRect.setAttribute("fill", "#E3F2FD");
            badgeRect.setAttribute("stroke", "#007AFF");
            badgeRect.setAttribute("stroke-width", "1");
            badgeGroup.appendChild(badgeRect);
            
            // Temp text
            const tempEl = document.createElementNS(svgNS, "text");
            tempEl.setAttribute("x", node.x);
            tempEl.setAttribute("y", node.y + tempYOffset);
            tempEl.setAttribute("text-anchor", "middle");
            tempEl.setAttribute("dominant-baseline", "middle");
            tempEl.setAttribute("font-size", tempFontSize);
            tempEl.setAttribute("font-weight", "bold");
            tempEl.setAttribute("fill", "#007AFF");
            tempEl.textContent = tempText;
            badgeGroup.appendChild(tempEl);
            
            svg.appendChild(badgeGroup);
        }

        // Recurse children
        if (node.children) {
            for (const child of node.children) drawNode(child);
        }
    }

    drawNode(root);
    container.appendChild(svg);
}

// Reset on input change
document.getElementById("expression").addEventListener("input", () => {
    const statusEl = document.getElementById("status");
    statusEl.innerText = "Awaiting Input...";
    statusEl.style.color = "#86868B";
    currentAST = null;
    document.getElementById("tree").innerHTML = "";
    document.getElementById("tac").innerText = "";
    const quadTbody = document.querySelector("#quadTable tbody");
    if (quadTbody) quadTbody.innerHTML = "";
});