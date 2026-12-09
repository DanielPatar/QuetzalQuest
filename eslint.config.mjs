import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Security rules (DESIGN §9.1/§9.3): no HTML injection sinks anywhere in app code.
    rules: {
      "react/no-danger": "error",
      "no-restricted-properties": ["error",
        { object: "document", property: "write", message: "Not allowed." },
      ],
      "no-restricted-syntax": ["error",
        { selector: "AssignmentExpression[left.property.name='innerHTML']", message: "Render text nodes; never assign innerHTML." },
        { selector: "AssignmentExpression[left.property.name='outerHTML']", message: "Not allowed." },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
