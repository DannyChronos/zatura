import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // TypeScript already covers this; disabling avoids false positives.
  {
    files: ['**/*.ts'],
    rules: {
      'no-undef': 'off',
      // A leading underscore is the usual "required by the signature, unused
      // here" marker, e.g. paystack's build(event, secret, _signedAt).
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },

  // Architecture rule: nothing enters the domain from the outside.
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*'],
              message: 'The domain stays pure: no Node builtins (fs, path, crypto...).',
            },
            {
              // Bare/external specifiers only: everything that is not a
              // relative path (./ or ../) and not a Node builtin.
              regex: '^(?!\\.)(?!node:)',
              message: 'The domain does not import any external package.',
            },
            {
              group: ['../**'],
              message: 'The domain does not import anything outside src/domain.',
            },
          ],
        },
      ],
    },
  },
);
