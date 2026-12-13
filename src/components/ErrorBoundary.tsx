import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Đã xảy ra lỗi ngoài ý muốn.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('A2K62 ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Ứng dụng gặp sự cố tạm thời khi kết nối dữ liệu.';
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.error?.includes('permission') || parsed?.error?.includes('PERMISSION_DENIED')) {
          friendly =
            'Bạn chưa có quyền thực hiện thao tác này hoặc phiên đăng nhập chưa được xác thực thành viên lớp A2K62.';
        } else if (parsed?.error?.includes('Quota exceeded')) {
          friendly =
            'Hạn mức sử dụng Firestore miễn phí hôm nay đã đạt giới hạn. Hạn mức sẽ tự động đặt lại vào ngày mai.';
        }
      } catch {
        // Not structured JSON error
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--a2-bg)', color: 'var(--a2-text)' }}>
          <div className="a2-card max-w-lg w-full p-8 text-center space-y-4">
            <h2 className="font-display text-2xl font-semibold">Rất tiếc, đã xảy ra lỗi</h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
              {friendly}
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '' });
                  window.location.reload();
                }}
                className="a2-btn-primary px-5 py-2.5 text-sm font-medium cursor-pointer"
              >
                Tải lại trang
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
