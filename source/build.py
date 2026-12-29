import base64,subprocess,pathlib
p=pathlib.Path
def uri(f,m): return f'data:{m};base64,'+base64.b64encode(p(f).read_bytes()).decode()
subprocess.run('npx esbuild src/main.js --bundle --minify --format=iife --outfile=dist/bundle.js --log-level=warning',shell=True,check=True)
fonts=''.join(f"@font-face{{font-family:'Chakra Petch';font-weight:{w};font-style:{s};src:url({uri(f'node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-{w}-{s}.woff2','font/woff2')}) format('woff2')}}" for w,s in [(500,'normal'),(700,'normal'),(700,'italic')])
html=p('src/index.html').read_text().replace('__FONTS__',fonts).replace('__FAVICON__',uri('src/icon.png','image/png')).replace('__LOGO__',uri('src/logo.webp','image/webp')).replace('__JS__',p('dist/bundle.js').read_text().replace('</script','<\\/script'))
p('dist/index.html').write_text(html); p('dist/bundle.js').unlink(); print(len(html)//1024,'KB')
