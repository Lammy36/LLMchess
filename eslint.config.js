import securityRules from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*'],
  },
  {
    files: ['**/*.rules'],
    languageOptions: {
      parser: securityRules.parser,
    },
    plugins: {
      '@firebase/security-rules': securityRules,
    },
    rules: {
      ...securityRules.configs.recommended.rules,
    },
  },
];
