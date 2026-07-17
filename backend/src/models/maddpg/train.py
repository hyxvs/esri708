"""
MADDPG 训练脚本
用于训练 MADDPG 模型并生成最优派单方案
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import numpy as np
import torch
import json
import time
from maddpg import MADDPGTrainer, create_mock_dispatch_data

def load_real_dispatch_data():
    """从数据库加载真实的调度数据"""
    try:
        from database import get_db_connection
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            SELECT id, ST_X(geom) as lng, ST_Y(geom) as lat, alarm_level, type
            FROM emergencies
            WHERE status IN ('待处理', '已转派')
        """)
        emergencies = [
            {
                'id': row[0],
                'lng': float(row[1]) if row[1] else 0,
                'lat': float(row[2]) if row[2] else 0,
                'alarm_level': row[3] or '中',
                'type': row[4] or 'SOS'
            }
            for row in cursor.fetchall()
        ]

        cursor.execute("""
            SELECT id, ST_X(geom) as lng, ST_Y(geom) as lat
            FROM staff
            WHERE geom IS NOT NULL
        """)
        staff = [
            {
                'id': row[0],
                'lng': float(row[1]) if row[1] else 0,
                'lat': float(row[2]) if row[2] else 0,
                'skills': ['护理']  # 默认技能
            }
            for row in cursor.fetchall()
        ]

        conn.close()
        return emergencies, staff

    except Exception as e:
        print(f"加载真实数据失败: {e}, 使用模拟数据")
        return None, None


def train_model(data_path=None, n_episodes=500):
    """训练 MADDPG 模型"""
    print("=" * 60)
    print("MADDPG 智能派单系统 - 模型训练")
    print("=" * 60)

    emergencies, staff = load_real_dispatch_data()

    if emergencies is None or staff is None:
        print("使用模拟数据训练...")
        emergencies, staff, _ = create_mock_dispatch_data()
    else:
        print(f"加载到 {len(emergencies)} 个紧急事件, {len(staff)} 个工作人员")

    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    print(f"使用设备: {device}")

    trainer = MADDPGTrainer(emergencies, staff, [], device)

    print(f"\n开始训练 (共 {n_episodes} 轮)...")
    print("-" * 40)

    results = trainer.train(n_episodes=n_episodes)

    print("-" * 40)
    print("\n训练完成!")
    print(f"训练轮次: {results['episodes']}")
    print(f"最近100轮平均奖励: {results['avg_reward_last_100']:.4f}")

    model_path = os.path.join(
        os.path.dirname(os.path.abspath(__file__)),
        'saved',
        'maddpg_model.pt'
    )
    os.makedirs(os.path.dirname(model_path), exist_ok=True)
    trainer.save_model(model_path)
    print(f"\n模型已保存到: {model_path}")

    return trainer, results


def get_optimal_dispatch(emergencies=None, staff_list=None):
    """获取最优派单方案"""
    from maddpg import DispatchEnvironment, create_mock_dispatch_data

    if emergencies is None or staff_list is None:
        emergencies, staff_list, _ = create_mock_dispatch_data()

    env = DispatchEnvironment(emergencies, staff_list, [])

    print("\n计算最优派单方案...")
    assignments = env.get_optimal_assignments()

    result = {
        'assignments': assignments,
        'total_emergencies': len(emergencies),
        'total_staff': len(staff_list),
        'assigned_count': len(assignments)
    }

    print(f"成功分配: {len(assignments)}/{len(emergencies)} 个紧急事件")

    return result


def evaluate_model(model_path):
    """评估已训练模型"""
    from maddpg import MADDPGTrainer, create_mock_dispatch_data

    emergencies, staff, _ = create_mock_dispatch_data()
    trainer = MADDPGTrainer(emergencies, staff, [])

    print(f"加载模型: {model_path}")
    if trainer.load_model(model_path):
        print("模型加载成功!")

        results = trainer.get_training_results()
        print(f"\n模型评估:")
        print(f"  训练轮次: {results['episodes']}")
        print(f"  平均奖励: {results['avg_reward_last_100']:.4f}")
    else:
        print("模型加载失败")


if __name__ == '__main__':
    import argparse

    parser = argparse.ArgumentParser(description='MADDPG 训练脚本')
    parser.add_argument('--episodes', type=int, default=500, help='训练轮次')
    parser.add_argument('--mode', type=str, default='train', choices=['train', 'dispatch', 'evaluate'])
    parser.add_argument('--model', type=str, default=None, help='模型路径')

    args = parser.parse_args()

    if args.mode == 'train':
        trainer, results = train_model(n_episodes=args.episodes)
        # 保存训练结果
        results_path = os.path.join(
            os.path.dirname(os.path.abspath(__file__)),
            'saved',
            'training_results.json'
        )
        os.makedirs(os.path.dirname(results_path), exist_ok=True)
        
        # 生成最优派单方案，使用训练时的真实数据
        dispatch_result = get_optimal_dispatch(trainer.emergencies, trainer.staff)
        
        # 合并训练结果和派单方案
        training_output = {
            **results,
            'assignments': dispatch_result['assignments'],
            'total_emergencies': dispatch_result['total_emergencies'],
            'total_staff': dispatch_result['total_staff'],
            'assigned_count': dispatch_result['assigned_count'],
            'training_time': time.strftime('%Y-%m-%d %H:%M:%S')
        }
        
        with open(results_path, 'w', encoding='utf-8') as f:
            json.dump(training_output, f, ensure_ascii=False, indent=2)
        print(f"训练结果已保存到: {results_path}")
    elif args.mode == 'dispatch':
        get_optimal_dispatch()
    elif args.mode == 'evaluate':
        if args.model:
            evaluate_model(args.model)
        else:
            print("请指定模型路径: --model <path>")
