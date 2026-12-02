import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/.__mf__temp/**'] },
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
);
