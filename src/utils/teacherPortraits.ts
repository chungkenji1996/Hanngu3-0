import fWarmImg from "../assets/images/teacher_f_warm_1797743884630.jpg";
import fLivelyImg from "../assets/images/teacher_f_lively_1797743887889.jpg";
import fPoeticImg from "../assets/images/teacher_f_poetic_1797743887197.jpg";
import mWarmImg from "../assets/images/teacher_m_warm_1797743887132.jpg";
import mYouthImg from "../assets/images/teacher_m_youth_1797743887108.jpg";
import mCalmImg from "../assets/images/teacher_m_calm_1797743887539.jpg";
import type { TeacherPortraitKey } from "../types/hsk";

export const TEACHER_PORTRAITS: Record<TeacherPortraitKey, string> = {
  f_warm: fWarmImg,
  f_lively: fLivelyImg,
  f_poetic: fPoeticImg,
  m_warm: mWarmImg,
  m_youth: mYouthImg,
  m_calm: mCalmImg,
};
