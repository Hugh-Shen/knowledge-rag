
import tseslint from "typescript-eslint";
import vue from "eslint-plugin-vue";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  // 排除不需要检查的目录
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/coverage/**",
      "**/.turbo/**"
    ]
  },

  // TypeScript 推荐规则
  ...tseslint.configs.recommended,

  // Vue 推荐规则
  ...vue.configs["flat/recommended"],

  // 让 Vue SFC 中的 TypeScript Script 使用 TypeScript Parser
  {
    files: ["**/*.vue"],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser
      }
    }
  },

  // 放在最后，关闭与 Prettier 冲突的格式规则
  prettier
);
