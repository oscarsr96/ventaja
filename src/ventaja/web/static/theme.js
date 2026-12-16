// Applied before the first paint (classic script in <head>): dark unless the user chose light.
try { document.documentElement.dataset.theme = localStorage.getItem('ventaja-theme') || 'dark'; }
catch (e) { document.documentElement.dataset.theme = 'dark'; }
