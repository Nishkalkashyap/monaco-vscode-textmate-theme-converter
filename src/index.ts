import { IVSCodeTheme, IMonacoThemeRule } from "./interfaces";
import * as fs from 'fs-extra';
import * as path from 'path';
import * as monaco from 'monaco-editor';
export * from './interfaces';

function loadTheme(filePath: string, seen = new Set<string>()): IVSCodeTheme {
    const file = fs.realpathSync(filePath);
    if (seen.has(file)) {
        throw new Error(`Circular theme include: ${filePath}`);
    }
    seen.add(file);

    const source = fs.readFileSync(filePath, 'utf8').replace(/(\/\/").+?[\n\r]/g, '');
    const theme: IVSCodeTheme = JSON.parse(source);
    if (!theme.include) {
        return theme;
    }

    const parent = loadTheme(path.resolve(path.dirname(filePath), theme.include), seen);
    return {
        ...theme,
        colors: { ...parent.colors, ...theme.colors },
        tokenColors: [...(parent.tokenColors || []), ...(theme.tokenColors || [])]
    };
}

export function convertThemeFromFilePath(inputFilePath: string, outputFilePath: string){
    const exists = fs.existsSync(inputFilePath);
    if(!exists) throw Error('Filepath does not exists');

    const stats = fs.statSync(inputFilePath);
    const isFile = stats.isFile();
    if(!isFile) throw Error('Expected an input file path, got a directory');

    const convertedTheme = convertTheme(loadTheme(inputFilePath));
    fs.ensureFileSync(outputFilePath);
    fs.writeFileSync(outputFilePath, JSON.stringify(convertedTheme, null, 4));
}

export function convertThemeFromDir(inputDir: string, outDir: string) {

    const callBack = async (fileName: string) => {
        try {
            const filePath = path.join(inputDir, fileName);
            if ((await fs.stat(filePath)).isDirectory()) {
                return;
            }
            const out = convertTheme(loadTheme(filePath));
            fs.ensureFileSync(path.join(outDir, fileName));
            await fs.writeFile(path.join(outDir, fileName), JSON.stringify(out));
        } catch (err) {
            throw new Error(err);
        }
    }

    fs.readdirSync(inputDir).map(callBack);
}

export function convertTheme(theme: IVSCodeTheme): monaco.editor.IStandaloneThemeData {

    const monacoThemeRule: IMonacoThemeRule = [];
    const returnTheme: monaco.editor.IStandaloneThemeData = {
        inherit: false,
        base: 'vs-dark',
        colors: theme.colors,
        rules: monacoThemeRule,
        encodedTokensColors: []
    };

    theme.tokenColors.map((color) => {

        if (typeof color.scope == 'string') {

            const split = color.scope.split(',');

            if (split.length > 1) {
                color.scope = split;
                evalAsArray();
                return;
            }



            monacoThemeRule.push(Object.assign({}, color.settings, {
                // token: color.scope.replace(/\s/g, '')
                token: color.scope
            }));
            return;
        }

        evalAsArray();

        function evalAsArray() {
            if (color.scope) {
                (color.scope as string[]).map((scope) => {
                    monacoThemeRule.push(Object.assign({}, color.settings, {
                        token: scope
                    }));
                });
            }
        }
    });

    return returnTheme;
}