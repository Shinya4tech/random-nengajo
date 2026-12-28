import ts from "typescript-eslint";
export default [
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parser: ts.parser },
    plugins: { "@typescript-eslint": ts.plugin },
    rules: {
      "@typescript-eslint/no-unused-vars": "error",
      "no-debugger": "error",
      "no-eval": "error",
      "no-constant-condition": "error",
      "no-unreachable": "error",
      eqeqeq: "error",
    },
  },
];
