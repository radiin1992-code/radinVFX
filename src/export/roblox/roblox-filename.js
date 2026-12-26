const INVALID_FILE_CHARS=/[<>:"/\\\\|?*\\u0000-\\u001f]/g;
export function sanitizeProjectFileBaseName(value){
 let name=String(value??'').normalize('NFKC').trim().replace(INVALID_FILE_CHARS,' ').replace(/[. ]+$/g,'').replace(/\\s+/g,' ');
 name=name.replace(/^\.+/,'').trim();
 if(!name||/^\.+$/.test(name))name='My Project';
 if(/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\\..*)?$/i.test(name))name='_'+name;
 return name.slice(0,120).replace(/[. ]+$/g,'')||'My Project';
}
export function projectExportFilename(projectName,extension){
 const ext=String(extension??'').replace(/^\\.+/,'').toLowerCase();
 if(!/^[a-z0-9]{1,8}$/.test(ext))throw new Error('Invalid export extension');
 return sanitizeProjectFileBaseName(projectName)+'.'+ext;
}
