import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, LogOut, RotateCcw } from "lucide-react";
import { auth, signOut } from "../firebase";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
  signingOut: boolean;
}

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: "",
    isPermissionError: false,
    signingOut: false,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || "Đã xảy ra lỗi không mong muốn.";
    let isPermissionError = false;
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed?.error) {
        const lower = parsed.error.toLowerCase();
        if (lower.includes("quota")) {
          readable =
            "Hệ thống lưu trữ tạm thời đạt giới hạn miễn phí trong ngày. Dữ liệu sẽ khả dụng trở lại vào ngày mai.";
        } else if (lower.includes("permission")) {
          isPermissionError = true;
          readable =
            "Tài khoản hiện tại chưa đủ quyền truy cập dữ liệu này hoặc phiên đăng nhập đã hết hạn. Vui lòng đăng xuất và đăng nhập lại.";
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      if (readable.toLowerCase().includes("permission")) {
        isPermissionError = true;
      }
    }
    return {
      hasError: true,
      message: readable,
      isPermissionError,
      signingOut: false,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Application ErrorBoundary caught:", error, errorInfo);
  }

  handleReload = () => {
    this.setState({
      hasError: false,
      message: "",
      isPermissionError: false,
      signingOut: false,
    });
    window.location.reload();
  };

  handleSignOutAndReload = async () => {
    this.setState({ signingOut: true });
    try {
      localStorage.removeItem("hsk30_server_session_token");
    } catch {
      // ignore storage errors
    }
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // ignore signOut errors before reload
    }
    this.setState({
      hasError: false,
      message: "",
      isPermissionError: false,
      signingOut: false,
    });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 transition-colors">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Không thể tải phiên học tập
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {this.state.message}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                disabled={this.state.signingOut}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Tải lại ứng dụng
              </button>
              <button
                type="button"
                onClick={() => void this.handleSignOutAndReload()}
                disabled={this.state.signingOut}
                className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                  this.state.isPermissionError
                    ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                    : "bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <LogOut className="w-4 h-4" />
                {this.state.signingOut
                  ? "Đang đăng xuất..."
                  : "Đăng xuất & Đăng nhập lại"}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
