// Read the writer’s storyboard as data. Never execute a saved or submitted scene.
import ts from "typescript";
import { isGainScan } from "../gainscan-looks.js";

// Component, identifying shot field, and shared renderer directory when it differs from the style.
const boards = {
  gymmotion: ["GymMotion", "kind"],
  gymcomic: ["GymComic", "layout"],
  stickstory: ["StickStory", "tone"],
  whatif: ["WhatIf", "place"],
  ifyou: ["IfYou", "place"],
  inkstage: ["InkStage", "place"],
  flatscience: ["FlatScience", "view"],
  kutzergast: ["Kutzergast", "title"],
  atlastoons: ["AtlasToons", "title"],
  tinycinema: ["TinyCinema", "title"],
  toontales: ["ToonTales", "title"],
  lifearc: ["ToonTales", "title", "toontales"],
  chronicle: ["Chronicle", "mood"],
  gainscan: ["GainScanReel", "kind", "gainscan"],
};
export const isBoardReel = style => isGainScan(style) || Object.hasOwn(boards, style);

function literal(node) {
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isObjectLiteralExpression(node)) return Object.fromEntries(node.properties.map(p => {
    if (!ts.isPropertyAssignment(p) || !(ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) throw Error();
    return [p.name.text,literal(p.initializer)];
  }));
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isPrefixUnaryExpression(node) && node.operator===ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand)) return -Number(node.operand.text);
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) return node.kind === ts.SyntaxKind.TrueKeyword;
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) return literal(node.expression);
  throw Error();
}

export function inspectScene(code, style) {
  if (!isBoardReel(style)) return { kind: "custom", overlays: [], shots: [] };
  const [component, shotKey, renderer = style] = boards[isGainScan(style) ? "gainscan" : style];
  const source = ts.createSourceFile("Scene.tsx",code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const bindings = new Map(), aliases = new Set(), extras = new Set(), calls = [];
  let entry;
  for (const stmt of source.statements) {
    if (ts.isImportDeclaration(stmt) && stmt.moduleSpecifier.text?.endsWith("/src/" + renderer)) {
      for (const el of stmt.importClause?.namedBindings?.elements ?? [])
        if ((el.propertyName??el.name).text === component) aliases.add(el.name.text);
    }
    if (ts.isVariableStatement(stmt)) for (const d of stmt.declarationList.declarations) {
      if (d.initializer && ts.isIdentifier(d.name)) bindings.set(d.name.text,d.initializer);
      if (d.name.getText() === "Scene") entry=d.initializer;
    }
  }
  function visit(n) {
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
      const tag = n.tagName.getText();
      if (aliases.has(tag)) calls.push(n);
      else if (/^[A-Z]/.test(tag)) extras.add(tag);
    }
    ts.forEachChild(n,visit);
  }
  visit(source);
  const result = {kind:"custom",component,overlays:[...extras],shots:[]};
  if (calls.length!==1) return result;
  const node = calls[0], prop = node.attributes.properties.find(p=>p.name?.getText()==="shots");
  let expr = prop?.initializer?.expression;
  if (expr && ts.isIdentifier(expr)) expr=bindings.get(expr.text);
  try {
    const shots=literal(expr);
    if (!Array.isArray(shots) || !shots.length || !shots.every(s=>s && typeof s[shotKey]==="string")) return result;
    result.shots=shots;
  } catch { return result; }
  let body = entry?.body;
  while (body && ts.isParenthesizedExpression(body)) body=body.expression;
  const originalProps=entry?.parameters?.[0]?.name?.getText();
  const declarative=source.statements.every(stmt=>ts.isImportDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt) ||
    ts.isInterfaceDeclaration(stmt) || (ts.isVariableStatement(stmt) && !!(stmt.declarationList.flags&ts.NodeFlags.Const) &&
      stmt.declarationList.declarations.every(d=>d.initializer===entry || d.initializer===expr)));
  if (declarative && body===node && node.attributes.properties.length===2 && node.attributes.properties.some(p=>
    ts.isJsxSpreadAttribute(p) && p.expression.getText()===originalProps)) result.kind="storyboard";
  return result;
}
