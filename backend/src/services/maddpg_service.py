"""
MADDPG 智能派单服务
将 MADDPG 算法与现有后端系统集成
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

import numpy as np
import json
from typing import Dict, List, Optional, Tuple

class IntelligentDispatchService:
    def __init__(self, db_pool=None):
        self.db_pool = db_pool
        self.model_loaded = False
        self.model = None
        self.trainer = None

    def initialize(self):
        """初始化 MADDPG 模型"""
        try:
            from maddpg import MADDPGTrainer, create_mock_dispatch_data

            emergencies, staff, roads = self._load_dispatch_data()
            if not emergencies or not staff:
                emergencies, staff, roads = create_mock_dispatch_data()

            self.trainer = MADDPGTrainer(emergencies, staff, roads)
            self.model_loaded = True

            return {
                'status': 'initialized',
                'emergencies_count': len(emergencies),
                'staff_count': len(staff),
                'agents_count': len(staff)
            }
        except Exception as e:
            return {
                'status': 'error',
                'message': str(e)
            }

    def _load_dispatch_data(self) -> Tuple[List[Dict], List[Dict], List[Dict]]:
        """从数据库加载调度数据"""
        if not self.db_pool:
            return None, None, None

        try:
            import psycopg2

            conn = self.db_pool.getconn()
            cursor = conn.cursor()

            cursor.execute("""
                SELECT id, ST_X(geom) as lng, ST_Y(geom) as lat,
                       COALESCE(alarm_level, '中') as alarm_level,
                       COALESCE(type, 'SOS') as type
                FROM emergencies
                WHERE status IN ('待处理', '已转派')
                  AND geom IS NOT NULL
            """)
            emergency_rows = cursor.fetchall()

            emergencies = []
            for row in emergency_rows:
                if row[1] and row[2]:
                    emergencies.append({
                        'id': row[0],
                        'lng': float(row[1]),
                        'lat': float(row[2]),
                        'alarm_level': row[3],
                        'type': row[4]
                    })

            cursor.execute("""
                SELECT id, ST_X(geom) as lng, ST_Y(geom) as lat,
                       COALESCE(skills, '护理') as skills
                FROM staff
                WHERE status = '在线'
                  AND geom IS NOT NULL
            """)
            staff_rows = cursor.fetchall()

            staff = []
            for row in staff_rows:
                if row[1] and row[2]:
                    staff.append({
                        'id': row[0],
                        'lng': float(row[1]),
                        'lat': float(row[2]),
                        'skills': row[3].split(',') if row[3] else ['护理']
                    })

            cursor.close()
            self.db_pool.putconn(conn)

            return emergencies, staff, []

        except Exception as e:
            print(f"加载调度数据失败: {e}")
            return None, None, None

    def train(self, n_episodes: int = 500) -> Dict:
        """训练 MADDPG 模型"""
        if not self.model_loaded:
            self.initialize()

        if not self.trainer:
            return {'status': 'error', 'message': '模型初始化失败'}

        try:
            results = self.trainer.train(n_episodes=n_episodes)

            model_dir = os.path.join(
                os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                'saved_models'
            )
            os.makedirs(model_dir, exist_ok=True)
            model_path = os.path.join(model_dir, 'maddpg_dispatch.pt')
            self.trainer.save_model(model_path)

            return {
                'status': 'trained',
                'model_path': model_path,
                'episodes': results['episodes'],
                'avg_reward': results['avg_reward_last_100']
            }

        except Exception as e:
            return {'status': 'error', 'message': str(e)}

    def get_dispatch_plan(self, use_trained_model: bool = False) -> Dict:
        """获取最优派单方案"""
        if not self.model_loaded:
            self.initialize()

        try:
            from maddpg import create_mock_dispatch_data

            emergencies, staff, roads = self._load_dispatch_data()

            if not emergencies or not staff:
                emergencies, staff, roads = create_mock_dispatch_data()

            from maddpg import DispatchEnvironment
            env = DispatchEnvironment(emergencies, staff, roads)

            assignments = env.get_optimal_assignments()

            formatted_assignments = []
            for a in assignments:
                emergency = next((e for e in emergencies if e['id'] == a['emergency_id']), None)
                staff_member = next((s for s in staff if s['id'] == a['staff_id']), None)

                if emergency and staff_member:
                    formatted_assignments.append({
                        'emergency_id': a['emergency_id'],
                        'emergency_name': emergency.get('type', '未知'),
                        'emergency_lng': emergency['lng'],
                        'emergency_lat': emergency['lat'],
                        'alarm_level': emergency.get('alarm_level', '中'),
                        'staff_id': a['staff_id'],
                        'staff_name': f"员工{a['staff_id']}",
                        'staff_lng': staff_member['lng'],
                        'staff_lat': staff_member['lat'],
                        'score': round(a['score'], 2),
                        'distance': round(a['distance'], 4)
                    })

            unassigned = [e for e in emergencies if not any(a['emergency_id'] == e['id'] for a in assignments)]

            return {
                'status': 'success',
                'total_emergencies': len(emergencies),
                'total_staff': len(staff),
                'assigned_count': len(assignments),
                'unassigned_count': len(unassigned),
                'assignments': formatted_assignments,
                'unassigned_emergencies': [
                    {
                        'id': e['id'],
                        'type': e.get('type', '未知'),
                        'alarm_level': e.get('alarm_level', '中'),
                        'lng': e['lng'],
                        'lat': e['lat']
                    }
                    for e in unassigned
                ]
            }

        except Exception as e:
            return {'status': 'error', 'message': str(e)}

    def get_realtime_recommendation(
        self,
        emergency_id: int,
        staff_candidates: List[int]
    ) -> Dict:
        """获取实时派单推荐"""
        if not self.model_loaded:
            self.initialize()

        try:
            emergencies, staff, _ = self._load_dispatch_data()

            if not emergencies or not staff:
                return {
                    'status': 'error',
                    'message': '无法加载数据'
                }

            target_emergency = next((e for e in emergencies if e['id'] == emergency_id), None)
            if not target_emergency:
                return {
                    'status': 'error',
                    'message': f'紧急事件 {emergency_id} 不存在'
                }

            candidates = [s for s in staff if s['id'] in staff_candidates]
            if not candidates:
                candidates = staff[:3]

            recommendations = []
            for s in candidates:
                distance = self._calculate_distance(
                    (target_emergency['lng'], target_emergency['lat']),
                    (s['lng'], s['lat'])
                )

                priority_score = {'高': 1.0, '中': 0.6, '低': 0.3}.get(
                    target_emergency.get('alarm_level', '中'), 0.3
                )

                score = (1000 - distance * 10000) * priority_score

                recommendations.append({
                    'staff_id': s['id'],
                    'staff_lng': s['lng'],
                    'staff_lat': s['lat'],
                    'distance': round(distance, 4),
                    'score': round(score, 2),
                    'rank': 0
                })

            recommendations.sort(key=lambda x: x['score'], reverse=True)
            for i, r in enumerate(recommendations):
                r['rank'] = i + 1

            return {
                'status': 'success',
                'emergency_id': emergency_id,
                'emergency_lng': target_emergency['lng'],
                'emergency_lat': target_emergency['lat'],
                'alarm_level': target_emergency.get('alarm_level', '中'),
                'recommendations': recommendations
            }

        except Exception as e:
            return {'status': 'error', 'message': str(e)}

    def _calculate_distance(self, loc1: Tuple[float, float], loc2: Tuple[float, float]) -> float:
        """计算两点间的欧几里得距离"""
        import math
        return math.sqrt((loc1[0] - loc2[0]) ** 2 + (loc1[1] - loc2[1]) ** 2)


dispatch_service = IntelligentDispatchService()


def get_dispatch_service() -> IntelligentDispatchService:
    """获取全局派单服务实例"""
    return dispatch_service
