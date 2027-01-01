import { describe, expect, it } from 'vitest';
import { strip, stripShaders } from '../../../tools/vite/glsl';

describe('shaders of the production build', () => {
  it('lose comments, indents and empty lines, and keep directives on their own line', () => {
    expect(strip('\n  // why\n  #include <common>\n\n  vec3 a = b; /* two\n lines */ a *= 2.0; // half\n')).toBe('\n#include <common>\nvec3 a = b; a *= 2.0;\n');
  });

  it('keep what the code fills in, also when it holds another template', () => {
    const source = 'const a = /* glsl */ `\n  float x = ${ f({ y: `}` }) }; // ${ note }\n  vec3 c;\n`;';
    expect(stripShaders(source)).toBe('const a = /* glsl */ `\nfloat x = ${ f({ y: `}` }) };\nvec3 c;\n`;');
  });

  it('leave every other string and the comments of the code alone', () => {
    const source = '// it\'s a `vec3` in a comment\nconst url = \'http://a // b\';\nconst t = `  two  spaces // kept`;\n/* `vec3 //` */\n';
    expect(stripShaders(source)).toBe(source);
  });
});
