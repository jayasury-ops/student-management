/**
 * Compute letter grade and 4.0 GPA scale from percentage.
 */
function gradeFor(pct) {
  if (pct === null || pct === undefined || Number.isNaN(pct)) {
    return { letter: 'N/A', gpa: 0.0 };
  }
  if (pct >= 90) return { letter: 'A+', gpa: 4.0 };
  if (pct >= 80) return { letter: 'A', gpa: 3.7 };
  if (pct >= 70) return { letter: 'B', gpa: 3.0 };
  if (pct >= 60) return { letter: 'C', gpa: 2.0 };
  if (pct >= 50) return { letter: 'D', gpa: 1.0 };
  return { letter: 'F', gpa: 0.0 };
}

/**
 * Aggregate marks and attendance records into a unified academic summary for a student.
 */
function computeStudentReport(studentDoc, marks = [], attendanceRecords = []) {
  const student = typeof studentDoc.toJSON === 'function' ? studentDoc.toJSON() : { ...studentDoc };

  let averagePct = null;
  if (marks.length > 0) {
    const totalScore = marks.reduce((sum, m) => sum + Number(m.score || 0), 0);
    const totalMax = marks.reduce((sum, m) => sum + Number(m.maxScore || 0), 0);
    if (totalMax > 0) {
      averagePct = Math.round(((totalScore / totalMax) * 100) * 100) / 100;
    }
  }

  const { letter, gpa } = gradeFor(averagePct);

  const presentCount = attendanceRecords.filter((a) => a.status === 'present').length;
  const lateCount = attendanceRecords.filter((a) => a.status === 'late').length;
  const absentCount = attendanceRecords.filter((a) => a.status === 'absent').length;
  const totalAttendance = attendanceRecords.length;
  const attendanceRate =
    totalAttendance > 0
      ? Math.round((((presentCount + lateCount * 0.5) / totalAttendance) * 100) * 100) / 100
      : null;

  return {
    ...student,
    averagePct,
    letterGrade: letter,
    gpa,
    subjectsCount: marks.length,
    attendanceRate,
    attendanceSummary: {
      present: presentCount,
      late: lateCount,
      absent: absentCount,
      total: totalAttendance,
    },
  };
}

module.exports = { gradeFor, computeStudentReport };
