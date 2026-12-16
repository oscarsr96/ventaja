# Shot 8: from a clean clone to the running app. Usage: vhs scripts/video/clean-clone.tape
Output captures/p8-clean-clone.mp4
Set Shell "bash"
Set Width 1920
Set Height 1080
Set FontSize 30
Set Padding 60
Set Theme "Builtin Dark"
Set TypingSpeed 45ms
Set WaitTimeout 300s

Hide
Type "export PS1='$ ' && cd $(mktemp -d) && clear"
Enter
Show

Sleep 600ms
Type "git clone -q https://github.com/oscarsr96/ventaja && cd ventaja"
Sleep 300ms
Enter
Wait /\$$/
Sleep 600ms
Type "uv sync -q"
Sleep 300ms
Enter
Wait /\$$/
Sleep 600ms
Type "uv run ventaja app --no-open --port 8766"
Sleep 300ms
Enter
Wait+Screen /ventaja app at http/
Sleep 3s
Ctrl+C
Sleep 500ms
