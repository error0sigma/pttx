document.addEventListener("DOMContentLoaded", () => {
    // Инициализация CodeMirror
    const textarea = document.getElementById("code-editor");
    const editor = CodeMirror.fromTextArea(textarea, {
        mode: "python",
        theme: "dracula",
        lineNumbers: true,
        indentUnit: 4,
        matchBrackets: true,
        autoCloseBrackets: true
    });

    const sampleCode = document.getElementById("sample-code").textContent.trim();
    editor.setValue(sampleCode);

    const loadExampleBtn = document.getElementById("load-example-btn");
    const convertBtn = document.getElementById("convert-btn");
    const statusPanel = document.getElementById("status-panel");
    const btnText = document.getElementById("btn-text");

    const codeContainer = document.getElementById("code-container");
    const expandOverlay = document.getElementById("expand-overlay");
    const expandBtn = document.getElementById("expand-btn");
    const expandIcon = document.getElementById("expand-icon");
    const editorWrapper = document.getElementById("editor-wrapper");
    
    let isExpanded = false;
    const COLLAPSE_HEIGHT_PX = 350;

    function checkEditorHeight() {
        // Calculate the total height of the content in CodeMirror
        const info = editor.getScrollInfo();
        
        if (info.height > COLLAPSE_HEIGHT_PX + 20) {
            // Code is tall
            if (!isExpanded) {
                // Should be collapsed
                editor.getWrapperElement().classList.add('collapsed-mode');
                expandOverlay.classList.remove('hidden');
            } else {
                // Keep expanded
                editor.getWrapperElement().classList.remove('collapsed-mode');
                expandOverlay.classList.add('hidden');
            }
        } else {
            // Code is short enough
            editor.getWrapperElement().classList.remove('collapsed-mode');
            expandOverlay.classList.add('hidden');
        }
    }

    editor.on("change", () => {
        checkEditorHeight();
    });
    
    // Initial check
    setTimeout(checkEditorHeight, 100);

    expandBtn.addEventListener("click", () => {
        isExpanded = !isExpanded;
        
        if (isExpanded) {
            // Expand
            editor.getWrapperElement().classList.remove('collapsed-mode');
            editor.getWrapperElement().classList.add('expanded-mode');
            expandIcon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7"></path>`; // up arrow
            // Do not hide the overlay completely, but we can make it smaller or remove gradient
            expandOverlay.classList.replace('bg-gradient-to-t', 'bg-transparent');
            expandOverlay.classList.replace('h-28', 'h-12');
            
            // Re-check heights so CodeMirror knows it can scroll
            editor.refresh();
        } else {
            // Collapse
            editor.getWrapperElement().classList.add('collapsed-mode');
            editor.getWrapperElement().classList.remove('expanded-mode');
            expandIcon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>`; // down arrow
            expandOverlay.classList.replace('bg-transparent', 'bg-gradient-to-t');
            expandOverlay.classList.replace('h-12', 'h-28');
            
            // Scroll to top of CodeMirror so user isn't lost at the bottom
            editor.scrollTo(0, 0);
            editor.refresh();
        }
    });

    const baseStatusClasses = "status-panel flex items-center gap-4 p-4 rounded-xl border flex-1 mb-4 flex-wrap";
    function setStatus(type, message) {
        let typeClasses = "";
        if (type === "loading") typeClasses = "bg-blue-900/30 border-blue-500 text-blue-300";
        else if (type === "success") typeClasses = "bg-green-900/30 border-green-500 text-green-300";
        else if (type === "error") typeClasses = "bg-red-900/30 border-red-500 text-red-300";
        else typeClasses = "bg-gray-800/50 border-gray-700 text-gray-400";

        statusPanel.className = `${baseStatusClasses} ${typeClasses}`;
        if (type === "loading") {
            statusPanel.innerHTML = `<div class="loader" style="margin-right: 10px; vertical-align: middle;"></div><span style="vertical-align: middle;">${message}</span>`;
        } else {
            statusPanel.textContent = message;
        }
        statusPanel.style.display = "flex";
    }

    function clearStatus() {
        statusPanel.className = `${baseStatusClasses} bg-gray-800/50 border-gray-700 text-gray-400`;
        statusPanel.textContent = "Ожидание действий...";
    }

    function setButtonLoading(loading) {
        if (loading) {
            convertBtn.disabled = true;
            btnText.innerHTML = `<div class="flex items-center justify-center gap-2"><div class="loader" style="width: 14px; height: 14px; border-width: 2px; border-top-color: white;"></div><span>Собираем...</span></div>`;
        } else {
            convertBtn.disabled = false;
            btnText.textContent = "Создать презентацию";
        }
    }

    loadExampleBtn.addEventListener("click", () => {
        // Загружаем пример
        fetch('/examples/sample_code.txt')
            .then(res => {
                if (res.ok) return res.text();
                return sampleCode;
            })
            .then(text => {
                editor.setValue(text);
                clearStatus();
            })
            .catch(() => {
                editor.setValue(sampleCode);
            });
    });

    convertBtn.addEventListener("click", async () => {
        const code = editor.getValue().trim();
        
        if (!code) {
            setStatus("error", "Пожалуйста, введите код");
            return;
        }

        setStatus("loading", "Выполнение кода и создание презентации...");
        setButtonLoading(true);

        const formData = new FormData();
        formData.append("code", code);

        try {
            const response = await fetch("/convert", {
                method: "POST",
                body: formData
            });

            if (response.ok) {
                // Скачиваем файл
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.style.display = "none";
                a.href = url;
                
                // Получаем имя файла из заголовков, если есть, иначе по умолчанию
                let filename = "presentation.pptx";
                const contentDisposition = response.headers.get("Content-Disposition");
                if (contentDisposition && contentDisposition.includes("filename=")) {
                    filename = contentDisposition.split("filename=")[1].replace(/"/g, "");
                }
                
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);

                setStatus("success", "Презентация успешно создана и начата загрузка!");
            } else {
                const data = await response.json();
                setStatus("error", data.error || "Произошла неизвестная ошибка при генерации");
            }
        } catch (error) {
            setStatus("error", "Ошибка сети или сервера: " + error.message);
        } finally {
            setButtonLoading(false);
        }
    });
});
