import type { WorkflowTaskWrite, WorkflowStepWrite, WorkflowWrite } from '../../services/workflowApi';
import { stepWrite } from './workflowContract';

export function personEvidenceSample(endpointKey: string, vi: boolean): { definition: WorkflowWrite; tasks: Array<WorkflowTaskWrite & { steps: WorkflowStepWrite[] }> } {
  if (!endpointKey) throw new Error(vi ? 'Cần có ít nhất một điểm đến đang hoạt động trên bản đồ.' : 'An ACTIVE map endpoint is required.');
  const done = vi ? 'Ghi nhận hoàn tất vòng tuần tra' : 'Log patrol completion';
  return {
    definition: { name: vi ? 'Tuần tra và ghi nhận người (Mẫu)' : 'Flow 1 v2 — Person evidence patrol',
      description: vi ? 'Đến điểm kiểm tra, đo cảm biến môi trường và quan sát người. Tự động chụp và lưu ảnh khi phát hiện người; hệ thống sẽ kiểm tra nhận diện trước khi cảnh báo.' : 'Visit a checkpoint, read raw sensors, and watch for people. Capture/upload only on detection; Backend evaluates recognition before alerting.',
      workflowType: 'PATROL', template: false, variableContract: {} },
    tasks: [{ name: vi ? 'Tuần tra điểm kiểm tra' : 'Inspect checkpoint', taskType: 'SEQUENCE', description: '', required: true, status: 'ENABLED', steps: [
      stepWrite('MOVE_TO_POINT', 'NAVIGATE', vi ? 'Đi đến điểm kiểm tra' : 'Move to checkpoint', { endpointKey, maxSpeed: 0.2 }, 90),
      stepWrite('READ_ENVIRONMENT', 'SENSE_AND_DETECT', vi ? 'Đọc cảm biến môi trường' : 'Read raw environment sensors', { sensors: ['SMOKE','TEMPERATURE'], durationSeconds: 3, sampleIntervalMs: 500 }, 8),
      stepWrite('ANALYZE_VISION', 'SENSE_AND_DETECT', vi ? 'Quan sát và chụp bằng chứng khi có người' : 'Watch for people and capture evidence', {
        mode: 'PERSON_DETECTION', minConfidence: 0.6, maxAgeSeconds: 3,
        onDetect: { captureEvidence: true, captureMode: 'BEST_SHOT', durationSeconds: 4, maxImages: 3, upload: true },
      }, 15),
      stepWrite('CHECK_IF', 'CONDITION', vi ? 'Kiểm tra kết quả nhận diện người lạ' : 'Check unknown identity at Backend', { leftOperand: 'recognition_status', operator: 'EQ', rightOperand: 'UNKNOWN', onTrue: 'CONTINUE', onFalse: done }, 10),
      stepWrite('PUSH_ALERT', 'NOTIFY', vi ? 'Thông báo người lạ' : 'Notify unknown person', { alertType: 'UNKNOWN_PERSON', severity: 'WARNING', message: vi ? 'Phát hiện người lạ tại điểm tuần tra. Vui lòng xem bằng chứng.' : 'An unknown person was detected at the checkpoint. Review the evidence.', recipientScope: 'HOUSE_MEMBERS' }),
      stepWrite('LOG_EVENT', 'NOTIFY', done, { eventType: 'PATROL_CHECKPOINT_DONE', severity: 'INFO', description: vi ? 'Đã hoàn tất kiểm tra điểm tuần tra.' : 'Checkpoint inspection completed.' }),
    ] }],
  };
}
