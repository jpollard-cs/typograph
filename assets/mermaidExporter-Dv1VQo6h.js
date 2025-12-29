class l{format="mermaid";description="Mermaid flowchart diagram";menuLabel="Export as Mermaid";extension=".mmd";async export(e,o){const t=e.snapshot.nodes,a=e.snapshot.edges;let s=`flowchart TD
`;return e.title&&(s+=`  %% ${this.sanitizeComment(e.title)}

`),t.forEach(n=>{const r=this.formatNode(n);s+=`  ${r}
`}),t.length>0&&a.length>0&&(s+=`
`),a.forEach(n=>{const r=this.formatEdge(n);s+=`  ${r}
`}),s}formatNode(e){const o=this.sanitizeLabel(e.label),t=this.getNodeShape(e.type);return`${e.id}${t.open}"${o}"${t.close}`}formatEdge(e){const t=e.style?.dashed??!1?"-.->":"-->";if(e.label){const a=this.sanitizeLabel(e.label);return`${e.source} ${t}|"${a}"| ${e.target}`}return`${e.source} ${t} ${e.target}`}getNodeShape(e){return{service:{open:"[",close:"]"},agent:{open:"[",close:"]"},database:{open:"[(",close:")]"},storage:{open:"[(",close:")]"},queue:{open:"([",close:"])"},eventbus:{open:"([",close:"])"},domain:{open:"{{",close:"}}"},tool:{open:">",close:"]"},repo:{open:"[/",close:"/]"}}[e]||{open:"[",close:"]"}}sanitizeLabel(e){return e.replace(/"/g,"#quot;").replace(/\n/g," ").replace(/\r/g,"").trim()}sanitizeComment(e){return e.replace(/\n/g," ").replace(/\r/g,"").trim()}}export{l as MermaidExportPlugin};
