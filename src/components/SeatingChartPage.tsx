import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Plus,
  Trash2,
  Save,
  Download,
  FileText,
  Edit3,
  Check,
  X,
  ArrowLeftRight,
  RotateCcw,
} from 'lucide-react';
import { doc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { useApp } from '../context/AppContext';
import { DeskUnit, MemberProfile, SeatingChart } from '../types';
import { AvatarDisplay, ConfirmModal } from './CommonUI';
import { generateSafeId, getInitials } from '../utils/mediaUtils';

type GradeNum = 10 | 11 | 12;

interface DragPayload {
  memberId: string;
  fromDeskId?: string;
  fromSide?: 'left' | 'right';
}

function buildDefaultDesks(rows: number, cols: number): DeskUnit[] {
  const list: DeskUnit[] = [];
  let idx = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      list.push({
        id: `desk_${r}_${c}_${idx}`,
        row: r,
        col: c,
        label: `Bàn ${idx}`,
        seatLeftMemberId: null,
        seatRightMemberId: null,
      });
      idx++;
    }
  }
  return list;
}

export function SeatingChartPage() {
  const {
    seatingCharts,
    members,
    user,
    isMember,
    isAdmin,
    setSelectedMemberForModal,
    setAuthModalOpen,
    refreshCollection,
    addToast,
  } = useApp();

  const [selectedGrade, setSelectedGrade] = useState<GradeNum>(12);
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [editMode, setEditMode] = useState(false);

  // Editable draft state
  const [versionName, setVersionName] = useState('');
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(2);
  const [teacherPosition, setTeacherPosition] =
    useState<SeatingChart['teacherPosition']>('top-left');
  const [boardPosition, setBoardPosition] = useState<SeatingChart['boardPosition']>('top');
  const [desks, setDesks] = useState<DeskUnit[]>([]);

  // Drag-and-drop + mobile tap-to-assign state
  const [dragData, setDragData] = useState<DragPayload | null>(null);
  const [selectedForPlace, setSelectedForPlace] = useState<DragPayload | null>(null);
  const [swapDeskId, setSwapDeskId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const memberMap = useMemo(() => {
    const map = new Map<string, MemberProfile>();
    members.forEach((m) => map.set(m.id, m));
    return map;
  }, [members]);

  const gradeCharts = useMemo(
    () => seatingCharts.filter((c) => c.grade === selectedGrade),
    [seatingCharts, selectedGrade]
  );

  const activeChart: SeatingChart | null = useMemo(() => {
    if (gradeCharts.length === 0) return null;
    return gradeCharts.find((c) => c.id === selectedVersionId) || gradeCharts[0];
  }, [gradeCharts, selectedVersionId]);

  useEffect(() => {
    if (activeChart) {
      setSelectedVersionId(activeChart.id);
      setVersionName(activeChart.versionName);
      setRows(activeChart.rows);
      setCols(activeChart.cols);
      setTeacherPosition(activeChart.teacherPosition);
      setBoardPosition(activeChart.boardPosition);
      setDesks(activeChart.desks);
    } else {
      setVersionName(`Lớp ${selectedGrade}A2 – Phiên bản mới`);
      setRows(3);
      setCols(2);
      setTeacherPosition('top-left');
      setBoardPosition('top');
      setDesks(buildDefaultDesks(3, 2));
    }
    setEditMode(false);
    setSelectedForPlace(null);
    setSwapDeskId(null);
  }, [activeChart?.id, selectedGrade]);

  // Seated vs Unseated members
  const seatedIds = useMemo(() => {
    const set = new Set<string>();
    desks.forEach((d) => {
      if (d.seatLeftMemberId) set.add(d.seatLeftMemberId);
      if (d.seatRightMemberId) set.add(d.seatRightMemberId);
    });
    return set;
  }, [desks]);

  const unseatedMembers = useMemo(
    () => members.filter((m) => !seatedIds.has(m.id)),
    [members, seatedIds]
  );

  const handleResizeGrid = (nextRows: number, nextCols: number) => {
    const clampedR = Math.max(1, Math.min(8, nextRows));
    const clampedC = Math.max(1, Math.min(6, nextCols));
    setRows(clampedR);
    setCols(clampedC);

    setDesks((prev) => {
      const next: DeskUnit[] = [];
      let idx = 1;
      for (let r = 0; r < clampedR; r++) {
        for (let c = 0; c < clampedC; c++) {
          const existing = prev.find((d) => d.row === r && d.col === c);
          if (existing) {
            next.push({ ...existing, label: existing.label || `Bàn ${idx}` });
          } else {
            next.push({
              id: generateSafeId('desk'),
              row: r,
              col: c,
              label: `Bàn ${idx}`,
              seatLeftMemberId: null,
              seatRightMemberId: null,
            });
          }
          idx++;
        }
      }
      return next;
    });
  };

  const handleAddDesk = () => {
    if (desks.length >= 48) {
      addToast('error', 'Số lượng bàn tối đa trong một sơ đồ là 48 bàn.');
      return;
    }
    const maxRow = desks.reduce((acc, d) => Math.max(acc, d.row), 0);
    // Find first open slot or add new row
    let targetR = 0;
    let targetC = 0;
    let found = false;
    for (let r = 0; r <= maxRow + 1 && !found; r++) {
      for (let c = 0; c < cols && !found; c++) {
        if (!desks.some((d) => d.row === r && d.col === c)) {
          targetR = r;
          targetC = c;
          found = true;
        }
      }
    }
    if (targetR + 1 > rows) setRows(Math.min(8, targetR + 1));
    setDesks((prev) => [
      ...prev,
      {
        id: generateSafeId('desk'),
        row: targetR,
        col: targetC,
        label: `Bàn ${prev.length + 1}`,
        seatLeftMemberId: null,
        seatRightMemberId: null,
      },
    ]);
  };

  const handleDeleteDesk = (deskId: string) => {
    setDesks((prev) => prev.filter((d) => d.id !== deskId));
  };

  const handleSwapDesks = (targetDeskId: string) => {
    if (!swapDeskId) {
      setSwapDeskId(targetDeskId);
      addToast('info', 'Chọn một bàn khác để hoán đổi vị trí hai bàn.');
      return;
    }
    if (swapDeskId === targetDeskId) {
      setSwapDeskId(null);
      return;
    }
    setDesks((prev) => {
      const idxA = prev.findIndex((d) => d.id === swapDeskId);
      const idxB = prev.findIndex((d) => d.id === targetDeskId);
      if (idxA === -1 || idxB === -1) return prev;
      const next = [...prev];
      const deskA = next[idxA];
      const deskB = next[idxB];
      next[idxA] = { ...deskA, row: deskB.row, col: deskB.col };
      next[idxB] = { ...deskB, row: deskA.row, col: deskA.col };
      return next;
    });
    setSwapDeskId(null);
    addToast('success', 'Đã hoán đổi vị trí hai bàn học.');
  };

  const assignMemberToSeat = (
    payload: DragPayload,
    targetDeskId: string,
    targetSide: 'left' | 'right'
  ) => {
    setDesks((prev) => {
      const targetDesk = prev.find((d) => d.id === targetDeskId);
      if (!targetDesk) return prev;
      const displacedMemberId =
        targetSide === 'left' ? targetDesk.seatLeftMemberId : targetDesk.seatRightMemberId;

      return prev.map((d) => {
        let left = d.seatLeftMemberId;
        let right = d.seatRightMemberId;

        // Clear source seat (and swap displaced member into it if dragging from another seat)
        if (payload.fromDeskId && d.id === payload.fromDeskId) {
          if (payload.fromSide === 'left') left = displacedMemberId ?? null;
          if (payload.fromSide === 'right') right = displacedMemberId ?? null;
        } else {
          // Ensure member doesn't stay duplicated in any other seat
          if (left === payload.memberId) left = null;
          if (right === payload.memberId) right = null;
        }

        // Place dragged member into target seat
        if (d.id === targetDeskId) {
          if (targetSide === 'left') left = payload.memberId;
          if (targetSide === 'right') right = payload.memberId;
        }

        return { ...d, seatLeftMemberId: left, seatRightMemberId: right };
      });
    });
  };

  const removeSeatMember = (deskId: string, side: 'left' | 'right') => {
    setDesks((prev) =>
      prev.map((d) =>
        d.id === deskId
          ? {
              ...d,
              seatLeftMemberId: side === 'left' ? null : d.seatLeftMemberId,
              seatRightMemberId: side === 'right' ? null : d.seatRightMemberId,
            }
          : d
      )
    );
  };

  const handleSaveChart = async (asNewVersion: boolean) => {
    if (!user || !isMember) {
      setAuthModalOpen(true);
      addToast('info', 'Vui lòng đăng nhập thành viên A2K62 để lưu sơ đồ lớp.');
      return;
    }

    const cleanName = versionName.trim() || `Lớp ${selectedGrade}A2 – Phiên bản mới`;
    setSaving(true);
    const shouldCreate = asNewVersion || !activeChart || activeChart.isSample;
    const chartId = shouldCreate ? generateSafeId(`seat_${selectedGrade}`) : activeChart.id;
    const path = `seatingCharts/${chartId}`;

    try {
      if (shouldCreate) {
        await setDoc(doc(db, 'seatingCharts', chartId), {
          grade: selectedGrade,
          versionName: cleanName.slice(0, 120),
          rows,
          cols,
          teacherPosition,
          boardPosition,
          desks,
          isPublic: true,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'seatingCharts', chartId), {
          versionName: cleanName.slice(0, 120),
          rows,
          cols,
          teacherPosition,
          boardPosition,
          desks,
          updatedAt: serverTimestamp(),
        });
      }

      await refreshCollection('seatingCharts');
      setSelectedVersionId(chartId);
      setEditMode(false);
      addToast(
        'success',
        shouldCreate
          ? `Đã lưu phiên bản sơ đồ mới "${cleanName}" lên máy chủ!`
          : 'Đã cập nhật sơ đồ lớp thành công!'
      );
    } catch (err) {
      handleFirestoreError(err, shouldCreate ? OperationType.CREATE : OperationType.UPDATE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVersion = async () => {
    if (!activeChart || activeChart.isSample || !isAdmin) return;
    const path = `seatingCharts/${activeChart.id}`;
    try {
      await deleteDoc(doc(db, 'seatingCharts', activeChart.id));
      await refreshCollection('seatingCharts');
      setDeleteConfirmOpen(false);
      addToast('success', 'Đã xóa phiên bản sơ đồ lớp.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // High-resolution Canvas renderer for PNG and PDF export (100% reliable, crisp Vietnamese font)
  const renderChartToCanvas = (): HTMLCanvasElement => {
    const colW = 280;
    const rowH = 112;
    const padX = 56;
    const headerH = 110;
    const boardH = 95;
    const footerH = 48;

    const gridW = Math.max(2, cols) * colW + (Math.max(2, cols) - 1) * 26;
    const gridH = Math.max(1, rows) * rowH + (Math.max(1, rows) - 1) * 22;

    const width = Math.max(900, gridW + padX * 2);
    const height = headerH + boardH + gridH + footerH + 64;

    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(2, 2);

    // Background
    ctx.fillStyle = '#FAF8F5';
    ctx.fillRect(0, 0, width, height);

    // Title
    ctx.fillStyle = '#1F1B24';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SƠ ĐỒ LỚP A2K62 — LỚP ${selectedGrade}`, width / 2, 46);

    ctx.fillStyle = '#635B6E';
    ctx.font = '14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      `${versionName}  ·  Ba năm thanh xuân – Một đời thương nhớ`,
      width / 2,
      74
    );

    const drawBoardArea = (yStart: number) => {
      // Blackboard
      const bw = Math.min(460, width * 0.52);
      const bx = (width - bw) / 2;
      ctx.fillStyle = '#1F4D3A';
      ctx.beginPath();
      ctx.roundRect(bx, yStart, bw, 36, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BẢNG XANH & BỤC GIẢNG', width / 2, yStart + 23);

      // Teacher desk
      const tw = 150;
      let tx = padX;
      if (teacherPosition === 'top-center' || teacherPosition === 'bottom-center') {
        tx = (width - tw) / 2;
      } else if (teacherPosition === 'top-right') {
        tx = width - padX - tw;
      }
      ctx.fillStyle = '#D9B99B';
      ctx.strokeStyle = '#9C7A5B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx, yStart + 46, tw, 34, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3B2818';
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Bàn Giáo Viên', tx + tw / 2, yStart + 68);
    };

    const gridStartY = boardPosition === 'top' ? headerH + boardH + 20 : headerH + 20;
    if (boardPosition === 'top') {
      drawBoardArea(headerH);
    }

    // Draw desks
    const startX = (width - gridW) / 2;
    desks.forEach((desk) => {
      const dx = startX + desk.col * (colW + 26);
      const dy = gridStartY + desk.row * (rowH + 22);

      // Wooden desk frame
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#D5C9BC';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(dx, dy, colW, rowH, 12);
      ctx.fill();
      ctx.stroke();

      // Desk label bar
      ctx.fillStyle = '#F3ECE2';
      ctx.beginPath();
      ctx.roundRect(dx + 1, dy + 1, colW - 2, 26, [11, 11, 0, 0]);
      ctx.fill();
      ctx.fillStyle = '#6B5B4D';
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(desk.label || `Hàng ${desk.row + 1} - Cột ${desk.col + 1}`, dx + colW / 2, dy + 18);

      // Draw Left & Right Seats
      const seatSides: Array<{ id: string | null; x: number }> = [
        { id: desk.seatLeftMemberId, x: dx + 10 },
        { id: desk.seatRightMemberId, x: dx + colW / 2 + 4 },
      ];
      const seatW = colW / 2 - 14;

      seatSides.forEach(({ id, x }) => {
        const mem = id ? memberMap.get(id) : null;
        ctx.fillStyle = mem ? '#FAF9FC' : '#F6F5F4';
        ctx.strokeStyle = mem ? '#E2D9EC' : '#E7E5E4';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x, dy + 34, seatW, 68, 8);
        ctx.fill();
        ctx.stroke();

        if (mem) {
          // Avatar circle
          ctx.fillStyle = mem.avatarColor || '#C94E77';
          ctx.beginPath();
          ctx.arc(x + seatW / 2, dy + 56, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(getInitials(mem.fullName), x + seatW / 2, dy + 60);

          // Name
          ctx.fillStyle = '#1F1B24';
          ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
          const shortName =
            mem.fullName.length > 17 ? `${mem.fullName.slice(0, 16)}…` : mem.fullName;
          ctx.fillText(shortName, x + seatW / 2, dy + 88);
        } else {
          ctx.fillStyle = '#9CA3AF';
          ctx.font = '11px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Chỗ trống', x + seatW / 2, dy + 72);
        }
      });
    });

    if (boardPosition === 'bottom') {
      drawBoardArea(gridStartY + gridH + 24);
    }

    // Footer
    ctx.fillStyle = '#8A8094';
    ctx.font = '11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `A2K62 – THANH XUÂN CỦA CHÚNG TA · Xuất ngày ${new Date().toLocaleDateString('vi-VN')}`,
      width / 2,
      height - 18
    );

    return canvas;
  };

  const handleExportPNG = () => {
    const canvas = renderChartToCanvas();
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `SoDoLop_${selectedGrade}A2_A2K62.png`;
    a.click();
    addToast('success', `Đã xuất sơ đồ lớp ${selectedGrade} thành ảnh PNG!`);
  };

  const handleExportPDF = () => {
    const canvas = renderChartToCanvas();
    const imgData = canvas.toDataURL('image/png');
    const orientation = canvas.width >= canvas.height ? 'l' : 'p';
    const pdf = new jsPDF({
      orientation,
      unit: 'px',
      format: [canvas.width / 2, canvas.height / 2],
    });
    pdf.addImage(imgData, 'PNG', 0, 0, canvas.width / 2, canvas.height / 2);
    pdf.save(`SoDoLop_${selectedGrade}A2_A2K62.pdf`);
    addToast('success', `Đã xuất sơ đồ lớp ${selectedGrade} thành tệp PDF!`);
  };

  const sortedDesksByGrid = useMemo(() => {
    const grid: Array<Array<DeskUnit | null>> = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => null)
    );
    desks.forEach((d) => {
      if (d.row < rows && d.col < cols) {
        grid[d.row][d.col] = d;
      }
    });
    return grid;
  }, [desks, rows, cols]);

  const renderBoardBlock = () => (
    <div className="space-y-3 py-2">
      <div className="max-w-lg mx-auto rounded-lg py-2.5 px-4 text-center text-xs font-semibold tracking-wide text-white bg-emerald-900 shadow-xs">
        BẢNG XANH · BỤC GIẢNG LỚP {selectedGrade}A2
      </div>
      <div
        className={`flex ${
          teacherPosition === 'top-left'
            ? 'justify-start'
            : teacherPosition === 'top-right'
            ? 'justify-end'
            : 'justify-center'
        }`}
      >
        <div
          className="px-5 py-2.5 rounded-lg border text-xs font-semibold"
          style={{
            backgroundColor: 'var(--a2-surface-subtle)',
            borderColor: 'var(--a2-border)',
          }}
        >
          Bàn Giáo Viên
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-7 yearbook-page-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
            Chương 02 · Sơ đồ chỗ ngồi 3 năm THPT
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">BA NĂM – BA DẤU ẤN</h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--a2-text-muted)' }}>
            Nhớ lại từng chỗ ngồi từ năm lớp 10 đến lớp 12. Nhấn vào tên bất kỳ bạn nào để mở hồ sơ kỷ yếu, hoặc bật chế độ chỉnh sửa để kéo thả đổi chỗ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPNG}
            className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất ảnh PNG
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Xuất PDF
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isMember) {
                setAuthModalOpen(true);
                addToast('info', 'Đăng nhập thành viên A2K62 để chỉnh sửa và lưu sơ đồ lớp.');
                return;
              }
              setEditMode((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              editMode ? 'a2-btn-secondary' : 'a2-btn-primary'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            {editMode ? 'Thoát chỉnh sửa' : 'Chỉnh sửa sơ đồ'}
          </button>
        </div>
      </div>

      {/* Grade Tabs + Version Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div
          className="inline-flex items-center p-1 rounded-xl border self-start"
          style={{ backgroundColor: 'var(--a2-surface-subtle)', borderColor: 'var(--a2-border)' }}
        >
          {([10, 11, 12] as GradeNum[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGrade(g)}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                selectedGrade === g ? 'a2-btn-primary shadow-xs' : 'hover:opacity-80'
              }`}
            >
              Năm học lớp {g}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-medium" style={{ color: 'var(--a2-text-muted)' }}>
            Phiên bản sơ đồ:
          </label>
          <select
            value={selectedVersionId}
            onChange={(e) => setSelectedVersionId(e.target.value)}
            className="a2-input px-3 py-2 text-xs font-medium min-w-[220px]"
          >
            {gradeCharts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.versionName} {c.isSample ? '(Mẫu)' : ''}
              </option>
            ))}
          </select>
          {isAdmin && activeChart && !activeChart.isSample && (
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              title="Xóa phiên bản này"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Editor Control Panel */}
      {editMode && (
        <div className="a2-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="space-y-1 text-xs font-medium">
              <span>Tên phiên bản sơ đồ</span>
              <input
                type="text"
                maxLength={120}
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs font-medium">
                <span>Số hàng ({rows})</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={rows}
                  onChange={(e) => handleResizeGrid(Number(e.target.value), cols)}
                  className="a2-input w-full px-3 py-2 text-xs font-mono-num"
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Số dãy ({cols})</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={cols}
                  onChange={(e) => handleResizeGrid(rows, Number(e.target.value))}
                  className="a2-input w-full px-3 py-2 text-xs font-mono-num"
                />
              </label>
            </div>
            <label className="space-y-1 text-xs font-medium">
              <span>Vị trí bàn giáo viên</span>
              <select
                value={teacherPosition}
                onChange={(e) =>
                  setTeacherPosition(e.target.value as SeatingChart['teacherPosition'])
                }
                className="a2-input w-full px-3 py-2 text-xs"
              >
                <option value="top-left">Góc trái trên</option>
                <option value="top-center">Chính giữa trên</option>
                <option value="top-right">Góc phải trên</option>
                <option value="bottom-center">Cuối lớp</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>Vị trí bảng & bục giảng</span>
              <select
                value={boardPosition}
                onChange={(e) =>
                  setBoardPosition(e.target.value as SeatingChart['boardPosition'])
                }
                className="a2-input w-full px-3 py-2 text-xs"
              >
                <option value="top">Phía trên sơ đồ</option>
                <option value="bottom">Phía dưới sơ đồ</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--a2-border)' }}>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddDesk}
                className="a2-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm bàn học
              </button>
              <button
                type="button"
                onClick={() => {
                  setDesks((prev) =>
                    prev.map((d) => ({ ...d, seatLeftMemberId: null, seatRightMemberId: null }))
                  );
                  addToast('info', 'Đã làm trống tất cả chỗ ngồi trên bản nháp.');
                }}
                className="a2-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Xếp lại từ đầu
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveChart(true)}
                className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Lưu thành phiên bản mới
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveChart(false)}
                className="a2-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> {saving ? 'Đang lưu...' : 'Lưu sơ đồ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Classroom Top-Down Floorplan + Sidebar */}
      <div className={`grid grid-cols-1 ${editMode ? 'lg:grid-cols-12' : ''} gap-6 items-start`}>
        {/* Classroom Grid */}
        <div className={`${editMode ? 'lg:col-span-9' : ''} a2-card p-5 sm:p-7 space-y-6 overflow-x-auto`}>
          {boardPosition === 'top' && renderBoardBlock()}

          <div className="space-y-4 min-w-[540px]">
            {sortedDesksByGrid.map((rowDesks, rIdx) => (
              <div
                key={`row_${rIdx}`}
                className="grid gap-4"
                style={{ gridTemplateColumns: `repeat(${cols}, minmax(220px, 1fr))` }}
              >
                {rowDesks.map((desk, cIdx) => {
                  if (!desk) {
                    return (
                      <div
                        key={`empty_${rIdx}_${cIdx}`}
                        className="rounded-xl border border-dashed p-4 flex items-center justify-center text-xs opacity-40 min-h-[108px]"
                        style={{ borderColor: 'var(--a2-border)' }}
                      >
                        Lối đi
                      </div>
                    );
                  }

                  const isSwapping = swapDeskId === desk.id;

                  return (
                    <div
                      key={desk.id}
                      className={`rounded-xl border overflow-hidden transition-all ${
                        isSwapping ? 'ring-2 ring-[var(--a2-accent)]' : ''
                      }`}
                      style={{
                        backgroundColor: 'var(--a2-surface)',
                        borderColor: 'var(--a2-border)',
                      }}
                    >
                      {/* Desk Header */}
                      <div
                        className="px-3 py-1.5 flex items-center justify-between text-[11px] font-medium border-b"
                        style={{
                          backgroundColor: 'var(--a2-surface-subtle)',
                          borderColor: 'var(--a2-border)',
                          color: 'var(--a2-text-muted)',
                        }}
                      >
                        <span>{desk.label || `Hàng ${rIdx + 1} · Dãy ${cIdx + 1}`}</span>
                        {editMode && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSwapDesks(desk.id)}
                              className="p-1 rounded hover:bg-black/10 cursor-pointer"
                              title="Hoán đổi vị trí bàn"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDesk(desk.id)}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Xóa bàn này"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Two Seats */}
                      <div className="grid grid-cols-2 gap-2 p-2.5">
                        {(['left', 'right'] as const).map((side) => {
                          const memId =
                            side === 'left' ? desk.seatLeftMemberId : desk.seatRightMemberId;
                          const mem = memId ? memberMap.get(memId) : null;

                          return (
                            <div
                              key={side}
                              draggable={editMode && Boolean(mem)}
                              onDragStart={() => {
                                if (editMode && mem) {
                                  setDragData({
                                    memberId: mem.id,
                                    fromDeskId: desk.id,
                                    fromSide: side,
                                  });
                                }
                              }}
                              onDragOver={(e) => {
                                if (editMode) e.preventDefault();
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                if (editMode && dragData) {
                                  assignMemberToSeat(dragData, desk.id, side);
                                  setDragData(null);
                                }
                              }}
                              onClick={() => {
                                if (editMode) {
                                  if (selectedForPlace) {
                                    assignMemberToSeat(selectedForPlace, desk.id, side);
                                    setSelectedForPlace(null);
                                  } else if (mem) {
                                    setSelectedForPlace({
                                      memberId: mem.id,
                                      fromDeskId: desk.id,
                                      fromSide: side,
                                    });
                                    addToast('info', `Đã chọn ${mem.fullName}. Nhấn vào một ghế khác để đổi chỗ.`);
                                  }
                                } else if (mem) {
                                  setSelectedMemberForModal(mem);
                                }
                              }}
                              className={`relative rounded-lg p-2 border flex flex-col items-center justify-center text-center min-h-[76px] transition-all cursor-pointer ${
                                selectedForPlace?.memberId === mem?.id && mem
                                  ? 'ring-2 ring-[var(--a2-accent)]'
                                  : ''
                              } ${editMode ? 'hover:border-[var(--a2-accent)]' : 'hover:opacity-90'}`}
                              style={{
                                backgroundColor: mem
                                  ? 'var(--a2-surface-subtle)'
                                  : 'transparent',
                                borderColor: 'var(--a2-border)',
                              }}
                            >
                              {mem ? (
                                <>
                                  {editMode && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        removeSeatMember(desk.id, side);
                                      }}
                                      className="absolute top-1 right-1 p-0.5 rounded hover:bg-black/10 text-rose-600 cursor-pointer"
                                      title="Bỏ khỏi ghế"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                  <AvatarDisplay
                                    name={mem.fullName}
                                    avatarUrl={mem.avatarUrl}
                                    color={mem.avatarColor}
                                    size="xs"
                                  />
                                  <span className="text-[11px] font-semibold mt-1.5 leading-tight line-clamp-2">
                                    {mem.fullName}
                                  </span>
                                </>
                              ) : (
                                <span
                                  className="text-[11px]"
                                  style={{ color: 'var(--a2-text-muted)' }}
                                >
                                  {editMode && selectedForPlace ? 'Đặt vào đây' : 'Ghế trống'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {boardPosition === 'bottom' && renderBoardBlock()}
        </div>

        {/* Unseated Students Palette (Visible in Edit Mode) */}
        {editMode && (
          <aside className="lg:col-span-3 a2-card p-5 space-y-3">
            <div>
              <h3 className="font-display text-base font-semibold">
                Chưa xếp chỗ ({unseatedMembers.length})
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--a2-text-muted)' }}>
                Kéo thả tên bạn vào bàn hoặc chạm chọn bạn rồi chạm vào ghế trống.
              </p>
            </div>
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {unseatedMembers.length === 0 ? (
                <p className="text-xs py-4 text-center" style={{ color: 'var(--a2-text-muted)' }}>
                  Tất cả thành viên đã có chỗ ngồi!
                </p>
              ) : (
                unseatedMembers.map((m) => {
                  const isPicked = selectedForPlace?.memberId === m.id;
                  return (
                    <div
                      key={m.id}
                      draggable
                      onDragStart={() => setDragData({ memberId: m.id })}
                      onClick={() =>
                        setSelectedForPlace(isPicked ? null : { memberId: m.id })
                      }
                      className={`flex items-center gap-2.5 p-2 rounded-lg border cursor-grab active:cursor-grabbing transition-all ${
                        isPicked ? 'ring-2 ring-[var(--a2-accent)]' : ''
                      }`}
                      style={{
                        backgroundColor: 'var(--a2-surface-subtle)',
                        borderColor: 'var(--a2-border)',
                      }}
                    >
                      <AvatarDisplay
                        name={m.fullName}
                        avatarUrl={m.avatarUrl}
                        color={m.avatarColor}
                        size="xs"
                      />
                      <span className="text-xs font-medium truncate flex-1">{m.fullName}</span>
                      {isPicked && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--a2-accent)' }} />}
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}
      </div>

      <ConfirmModal
        open={deleteConfirmOpen}
        title="Xóa phiên bản sơ đồ lớp"
        message={`Bạn có chắc muốn xóa phiên bản "${activeChart?.versionName}"?`}
        onConfirm={handleDeleteVersion}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
