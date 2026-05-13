import os
import io
import time
import glob
import sys
import threading
from flask import Flask, request, send_file, jsonify, render_template

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__, static_folder=os.path.join(BASE_DIR, 'static'), template_folder=os.path.join(BASE_DIR, 'templates'))

MAX_EXECUTION_TIME = 10  # Seconds
MAX_CODE_SIZE = 50 * 1024  # 50 KB

class ThreadWithReturnValue(threading.Thread):
    def __init__(self, target, args=(), kwargs=None):
        if kwargs is None:
            kwargs = {}
        super().__init__(target=target, args=args, kwargs=kwargs)
        self.exc = None
        self.return_value = None

    def run(self):
        try:
            self.return_value = self._target(*self._args, **self._kwargs)
        except BaseException as e:
            self.exc = e

    def join(self, timeout=None):
        super().join(timeout)
        if self.exc:
            raise self.exc
        return self.return_value

import tempfile
import shutil

def run_user_code(code):
    tmp_dir = tempfile.mkdtemp()
    
    patched_code = f"""
import pptx
_old_save = pptx.Presentation.save
def _new_save(self, file_path):
    import os
    if isinstance(file_path, str) and not file_path.startswith('/'):
        file_path = os.path.join(r'{tmp_dir}', os.path.basename(file_path))
    _old_save(self, file_path)
pptx.Presentation.save = _new_save
""" + code
    
    try:
        # Pre-compile to check for syntax errors
        byte_code = compile(patched_code, '<inline>', 'exec')
    except SyntaxError as e:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise ValueError(f"Синтаксическая ошибка: {e}")
    except Exception as e:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise ValueError(f"Ошибка компиляции: {e}")

    # Run without restrictions
    try:
        exec(byte_code, globals().copy())
    except Exception as e:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise ValueError(f"Ошибка выполнения: {e}")
    
    # Find created files
    new_files = [f for f in os.listdir(tmp_dir) if f.endswith('.pptx')]

    if not new_files:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise ValueError("Презентация не была сохранена. Убедитесь, что вы вызвали prs.save('имя.pptx')")

    # Pick the first created file
    created_file = os.path.join(tmp_dir, new_files[0])
    return created_file, tmp_dir


@app.route('/')
def index():
    return render_template('index.html')

@app.route('/examples/<path:filename>')
def serve_example(filename):
    base_dir = os.path.dirname(os.path.abspath(__file__))
    return send_file(os.path.join(base_dir, 'examples', filename))

@app.route('/convert', methods=['POST'])
def convert():
    code = request.form.get('code', '')
    
    if not code.strip():
        return jsonify({'error': 'Код не предоставлен'}), 400
        
    if len(code) > MAX_CODE_SIZE:
        return jsonify({'error': 'Превышен максимальный размер кода (50KB)'}), 400

    def execute_with_timeout():
        return run_user_code(code)

    thread = ThreadWithReturnValue(target=execute_with_timeout)
    thread.start()
    try:
        thread.join(timeout=MAX_EXECUTION_TIME)
    except Exception as e:
        return jsonify({'error': str(e)}), 400

    if thread.is_alive():
        return jsonify({'error': 'Время выполнения превышено (Timeout 10 сек)'}), 400

    created_file, tmp_dir = thread.return_value

    try:
        # Read the file to bytes to return it, then delete to free space
        with open(created_file, 'rb') as f:
            file_data = f.read()
            
        shutil.rmtree(tmp_dir, ignore_errors=True)
        
        return send_file(
            io.BytesIO(file_data),
            mimetype='application/vnd.openxmlformats-officedocument.presentationml.presentation',
            as_attachment=True,
            download_name='presentation.pptx'
        )
    except Exception as e:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        return jsonify({'error': f"Ошибка отправки файла: {e}"}), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 3000))
    app.run(host='0.0.0.0', port=port, debug=True)
