import webview
import uvicorn
import threading
import time
import requests
import sys
import os

if getattr(sys, "frozen", False):
    BASE_DIR = sys._MEIPASS
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))

from main import app, init_db

login_win = None
main_win = None
_login_succeeded = False

def run_server():
    init_db()
    uvicorn.run(app, host="127.0.0.1", port=18080, log_level="error")

def _exit_process():
    """强制退出整个进程，杀掉 uvicorn 服务器"""
    os._exit(0)

class Api:
    def do_login(self, username, password):
        global login_win, main_win, _login_succeeded
        try:
            resp = requests.post(
                "http://127.0.0.1:18080/api/login",
                data={"username": username, "password": password},
                timeout=15
            )
            if resp.status_code == 200:
                data = resp.json()
                token = data["access_token"]
                _login_succeeded = True
                # 主窗口加载时带上 token，因为两个窗口的 localStorage 隔离
                main_win.load_url(f"http://127.0.0.1:18080/?token={token}")
                main_win.show()
                login_win.destroy()
                return {"success": True, "token": token}
            else:
                return {"success": False, "detail": resp.json().get("detail", "登录失败")}
        except Exception as e:
            return {"success": False, "detail": "连接失败: {}".format(str(e))}

    def do_close(self):
        global login_win, main_win
        if login_win:
            login_win.destroy()
        if main_win:
            main_win.destroy()
        _exit_process()
        return "ok"

    def export_pdf(self, export_url, default_name, title):
        """弹出保存对话框并导出PDF"""
        global main_win
        try:
            win = webview.active_window()
            if not win:
                win = main_win
            result = win.create_file_dialog(
                webview.FileDialog.SAVE,
                save_filename=default_name,
                file_types=('PDF 文件 (*.pdf)',)
            )
            if not result or len(result) == 0:
                return {"success": False, "detail": "取消保存"}
            save_path = result[0] if isinstance(result, tuple) else result
            resp = requests.get(f"http://127.0.0.1:18080{export_url}", timeout=30)
            if resp.status_code == 200:
                with open(save_path, 'wb') as f:
                    f.write(resp.content)
                return {"success": True}
            else:
                return {"success": False, "detail": "生成PDF失败"}
        except Exception as e:
            return {"success": False, "detail": str(e)}



def _wait_for_server(host="127.0.0.1", port=18080, timeout=8):
    """通过 TCP 连接检测服务器启动，比 HTTP 轮询快得多"""
    import socket
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            s = socket.create_connection((host, port), timeout=1)
            s.close()
            return
        except OSError:
            time.sleep(0.1)

if __name__ == "__main__":
    t = threading.Thread(target=run_server, daemon=True)
    t.start()

    _wait_for_server()

    api = Api()

    # 获取屏幕尺寸，计算居中位置
    screens = webview.screens
    screen = screens[0] if screens else None
    if screen:
        login_x = screen.x + (screen.width - 420) // 2
        login_y = screen.y + (screen.height - 520) // 2
        main_x = screen.x + (screen.width - 1200) // 2
        main_y = screen.y + (screen.height - 800) // 2
    else:
        login_x = login_y = main_x = main_y = None

    main_win = webview.create_window(
        "账单管理系统",
        "http://127.0.0.1:18080/",
        width=1200,
        height=800,
        x=main_x,
        y=main_y,
        resizable=True,
        min_size=(900, 600),
        hidden=True,
        js_api=api
    )

    login_win = webview.create_window(
        "账单管理系统 - 登录",
        os.path.join(BASE_DIR, "templates/login.html"),
        width=420,
        height=520,
        x=login_x,
        y=login_y,
        resizable=False,
        frameless=True,
        js_api=api
    )

    # 关闭窗口时彻底退出整个进程
    def on_login_closed():
        if not _login_succeeded:
            _exit_process()
    def on_main_closed():
        _exit_process()

    login_win.events.closed += on_login_closed
    main_win.events.closed += on_main_closed

    webview.start(debug=False)
