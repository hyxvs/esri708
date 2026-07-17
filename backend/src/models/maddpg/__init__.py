"""
MADDPG (Multi-Agent Deep Deterministic Policy Gradient) 智能派单系统
基于 PyTorch 实现的强化学习算法

核心组件：
1. MADDPG Agent - 多智能体深度确定性策略梯度算法
2. Replay Buffer - 经验回放缓冲区
3. Dispatch Environment - 调度环境模拟器
4. Actor-Critic 网络
"""

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import torch.optim as optim
from collections import deque, namedtuple
import random
import math
from typing import List, Dict, Tuple, Optional
import json
import os

np.random.seed(42)
torch.manual_seed(42)

Experience = namedtuple('Experience', ['state', 'action', 'reward', 'next_state', 'done'])


class ActorNetwork(nn.Module):
    def __init__(self, state_dim: int, action_dim: int, hidden_dim: int = 256):
        super(ActorNetwork, self).__init__()
        self.fc1 = nn.Linear(state_dim, hidden_dim)
        self.fc2 = nn.Linear(hidden_dim, hidden_dim)
        self.fc3 = nn.Linear(hidden_dim, action_dim)
        self.action_dim = action_dim

    def forward(self, state: torch.Tensor) -> torch.Tensor:
        x = F.relu(self.fc1(state))
        x = F.relu(self.fc2(x))
        x = torch.tanh(self.fc3(x))
        return x


class CriticNetwork(nn.Module):
    def __init__(self, total_state_dim: int, total_action_dim: int, hidden_dim: int = 256):
        super(CriticNetwork, self).__init__()
        self.fc1 = nn.Linear(total_state_dim + total_action_dim, hidden_dim)
        self.fc2 = nn.Linear(hidden_dim, hidden_dim)
        self.fc3 = nn.Linear(hidden_dim, 1)

    def forward(self, states: torch.Tensor, actions: torch.Tensor) -> torch.Tensor:
        x = torch.cat([states, actions], dim=1)
        x = F.relu(self.fc1(x))
        x = F.relu(self.fc2(x))
        x = self.fc3(x)
        return x


class ReplayBuffer:
    def __init__(self, capacity: int = 100000):
        self.buffer = deque(maxlen=capacity)

    def push(self, state, action, reward, next_state, done):
        self.buffer.append(Experience(state, action, reward, next_state, done))

    def sample(self, batch_size: int) -> List[Experience]:
        return random.sample(self.buffer, batch_size)

    def __len__(self):
        return len(self.buffer)


class OUNoise:
    def __init__(self, action_dim: int, mu: float = 0.0, theta: float = 0.15, sigma: float = 0.2):
        self.action_dim = action_dim
        self.mu = mu
        self.theta = theta
        self.sigma = sigma
        self.state = np.ones(action_dim) * mu

    def reset(self):
        self.state = np.ones(self.action_dim) * self.mu

    def sample(self) -> np.ndarray:
        dx = self.theta * (self.mu - self.state) + self.sigma * np.random.randn(self.action_dim)
        self.state += dx
        return self.state


class MADDPGAgent:
    def __init__(
        self,
        agent_id: int,
        state_dim: int,
        action_dim: int,
        device: str = 'cpu',
        hidden_dim: int = 256,
        actor_lr: float = 0.001,
        critic_lr: float = 0.001,
        gamma: float = 0.99,
        tau: float = 0.01
    ):
        self.agent_id = agent_id
        self.state_dim = state_dim
        self.action_dim = action_dim
        self.gamma = gamma
        self.tau = tau
        self.device = device

        self.actor = ActorNetwork(state_dim, action_dim, hidden_dim).to(device)
        self.critic = CriticNetwork(state_dim, action_dim, hidden_dim).to(device)
        self.target_actor = ActorNetwork(state_dim, action_dim, hidden_dim).to(device)
        self.target_critic = CriticNetwork(state_dim, action_dim, hidden_dim).to(device)

        self.target_actor.load_state_dict(self.actor.state_dict())
        self.target_critic.load_state_dict(self.critic.state_dict())

        self.actor_optimizer = optim.Adam(self.actor.parameters(), lr=actor_lr)
        self.critic_optimizer = optim.Adam(self.critic.parameters(), lr=critic_lr)

        self.noise = OUNoise(action_dim)

    def get_action(self, state: np.ndarray, add_noise: bool = True) -> np.ndarray:
        state_tensor = torch.FloatTensor(state).unsqueeze(0).to(self.device)
        action = self.actor(state_tensor).detach().cpu().numpy()[0]
        if add_noise:
            action += self.noise.sample() * 0.1
        return np.clip(action, -1, 1)

    def update(self, memories: List[Experience], all_agents: List['MADDPGAgent']):
        if len(memories) < 64:
            return

        batch = random.sample(memories, 64)
        states = torch.FloatTensor(np.array([e.state for e in batch])).to(self.device)
        actions = torch.FloatTensor(np.array([e.action for e in batch])).to(self.device)
        rewards = torch.FloatTensor(np.array([e.reward for e in batch])).to(self.device)
        next_states = torch.FloatTensor(np.array([e.next_state for e in batch])).to(self.device)
        dones = torch.FloatTensor(np.array([e.done for e in batch])).to(self.device)

        # 计算下一个动作
        next_actions = self.target_actor(next_states)
        
        # 计算 Q 值
        next_q_values = self.target_critic(next_states, next_actions).squeeze()
        expected_q_values = rewards + self.gamma * next_q_values * (1 - dones)

        current_q_values = self.critic(states, actions).squeeze()

        # 计算损失
        critic_loss = F.mse_loss(current_q_values, expected_q_values.detach())

        # 更新 critic
        self.critic_optimizer.zero_grad()
        critic_loss.backward()
        torch.nn.utils.clip_grad_norm_(self.critic.parameters(), 0.5)
        self.critic_optimizer.step()

        # 更新 actor
        predicted_actions = self.actor(states)
        actor_loss = -self.critic(states, predicted_actions).mean()

        self.actor_optimizer.zero_grad()
        actor_loss.backward()
        torch.nn.utils.clip_grad_norm_(self.actor.parameters(), 0.5)
        self.actor_optimizer.step()

        # 软更新目标网络
        self.soft_update(self.target_actor, self.actor)
        self.soft_update(self.target_critic, self.critic)

    def soft_update(self, target, source):
        for target_param, param in zip(target.parameters(), source.parameters()):
            target_param.data.copy_(self.tau * param.data + (1.0 - self.tau) * target_param.data)


class DispatchEnvironment:
    def __init__(self, emergencies: List[Dict], staff: List[Dict], roads: List[Dict]):
        self.emergencies = emergencies
        self.staff = staff
        self.roads = roads
        self.n_agents = len(staff)
        self.n_emergencies = len(emergencies)

        self.state_dim = 10
        self.action_dim = self.n_emergencies

        self.current_step = 0
        self.max_steps = 100

        self.emergency_locations = {e['id']: (e['lng'], e['lat']) for e in emergencies}
        self.staff_locations = {s['id']: (s['lng'], s['lat']) for s in staff}
        self.staff_workloads = {s['id']: 0 for s in staff}

    def reset(self) -> List[np.ndarray]:
        self.current_step = 0
        states = []
        for staff_member in self.staff:
            state = self._get_state_for_agent(staff_member['id'])
            states.append(state)
        return states

    def _get_state_for_agent(self, staff_id: int) -> np.ndarray:
        staff = next((s for s in self.staff if s['id'] == staff_id), None)
        if staff is None:
            return np.zeros(self.state_dim)

        staff_loc = self.staff_locations[staff_id]
        unassigned_emergencies = [e for e in self.emergencies if not getattr(e, 'assigned', False)]

        features = []
        features.append(self.staff_workloads[staff_id] / 5.0)
        features.append(len([s for s in self.staff if self.staff_workloads[s['id']] == 0]) / max(1, self.n_agents))
        features.append(len(unassigned_emergencies) / max(1, self.n_emergencies))

        if unassigned_emergencies:
            avg_lng = np.mean([e['lng'] for e in unassigned_emergencies])
            avg_lat = np.mean([e['lat'] for e in unassigned_emergencies])
            features.append(avg_lng - staff_loc[0])
            features.append(avg_lat - staff_loc[1])

            nearest = min(unassigned_emergencies, key=lambda e: self._calculate_distance(staff_loc, (e['lng'], e['lat'])))
            features.append(self._calculate_distance(staff_loc, (nearest['lng'], nearest['lat'])) / 10000)
            features.append(self._get_priority_score(nearest))
        else:
            features.extend([0, 0, 0, 0])

        features.append(self.current_step / self.max_steps)
        features.append(1.0 if self.current_step > self.max_steps * 0.8 else 0.0)

        while len(features) < self.state_dim:
            features.append(0.0)

        return np.array(features[:self.state_dim], dtype=np.float32)

    def _calculate_distance(self, loc1: Tuple[float, float], loc2: Tuple[float, float]) -> float:
        return math.sqrt((loc1[0] - loc2[0]) ** 2 + (loc1[1] - loc2[1]) ** 2)

    def _get_priority_score(self, emergency: Dict) -> float:
        alarm_level = emergency.get('alarm_level', '低')
        level_scores = {'高': 1.0, '中': 0.6, '低': 0.3}
        return level_scores.get(alarm_level, 0.3)

    def step(self, actions: List[np.ndarray]) -> Tuple[List[np.ndarray], List[float], bool]:
        assignments = []

        for agent_id, action in enumerate(actions):
            staff_id = self.staff[agent_id]['id']
            action_idx = np.argmax(np.abs(action))

            if action_idx < len(self.emergencies):
                emergency = self.emergencies[action_idx]
                if not emergency.get('assigned', False):
                    assignments.append({
                        'staff_id': staff_id,
                        'emergency_id': emergency['id'],
                        'action_value': float(action[action_idx])
                    })
                    emergency['assigned'] = True
                    self.staff_workloads[staff_id] += 1

        rewards = self._calculate_rewards(assignments)
        self.current_step += 1

        states = [self._get_state_for_agent(s['id']) for s in self.staff]
        done = self.current_step >= self.max_steps

        return states, rewards, done

    def _calculate_rewards(self, assignments: List[Dict]) -> List[float]:
        rewards = [0.0] * self.n_agents

        for assignment in assignments:
            staff_id = assignment['staff_id']
            emergency_id = assignment['emergency_id']
            staff = next((s for s in self.staff if s['id'] == staff_id), None)
            emergency = next((e for e in self.emergencies if e['id'] == emergency_id), None)

            if staff and emergency:
                staff_loc = self.staff_locations[staff_id]
                emergency_loc = self.emergency_locations[emergency_id]
                distance = self._calculate_distance(staff_loc, emergency_loc)

                reward = 0
                reward += 10.0 - distance * 100
                reward += self._get_priority_score(emergency) * 5

                agent_idx = next((i for i, s in enumerate(self.staff) if s['id'] == staff_id), 0)
                rewards[agent_idx] = reward

        return rewards

    def get_optimal_assignments(self) -> List[Dict]:
        assignments = []
        sorted_emergencies = sorted(self.emergencies, key=lambda e: self._get_priority_score(e), reverse=True)

        for emergency in sorted_emergencies:
            best_staff = None
            best_score = -float('inf')

            for staff in self.staff:
                staff_loc = self.staff_locations[staff['id']]
                emergency_loc = self.emergency_locations[emergency['id']]
                distance = self._calculate_distance(staff_loc, emergency_loc)
                score = 1000 - distance * 100 + (5 - self.staff_workloads[staff['id']]) * 2

                if score > best_score:
                    best_score = score
                    best_staff = staff['id']

            if best_staff is not None:
                staff_loc = self.staff_locations[best_staff]
                emergency_loc = self.emergency_locations[emergency['id']]
                assignments.append({
                    'staff_id': best_staff,
                    'emergency_id': emergency['id'],
                    'score': best_score,
                    'distance': self._calculate_distance(staff_loc, emergency_loc),
                    'staff_lng': staff_loc[0],
                    'staff_lat': staff_loc[1],
                    'emergency_lng': emergency_loc[0],
                    'emergency_lat': emergency_loc[1]
                })
                self.staff_workloads[best_staff] += 1

        for assignment in assignments:
            staff_id = assignment['staff_id']
            emergency_id = assignment['emergency_id']
            for s in self.staff:
                if s['id'] == staff_id:
                    s['assigned'] = True
            for e in self.emergencies:
                if e['id'] == emergency_id:
                    e['assigned'] = True

        return assignments


class MADDPGTrainer:
    def __init__(
        self,
        emergencies: List[Dict],
        staff: List[Dict],
        roads: List[Dict],
        device: str = 'cpu'
    ):
        self.env = DispatchEnvironment(emergencies, staff, roads)
        self.emergencies = emergencies  # 保存紧急事件数据
        self.staff = staff  # 保存工作人员数据
        self.device = device
        self.n_agents = len(staff)

        self.agents = [
            MADDPGAgent(
                agent_id=i,
                state_dim=self.env.state_dim,
                action_dim=len(emergencies),
                device=device
            )
            for i in range(self.n_agents)
        ]

        self.replay_buffer = ReplayBuffer(capacity=100000)
        self.episode_count = 0
        self.training_history = []

    def train(self, n_episodes: int = 1000, batch_size: int = 64) -> Dict:
        for episode in range(n_episodes):
            states = self.env.reset()
            episode_reward = 0
            episode_rewards = [0.0] * self.n_agents

            for agent in self.agents:
                agent.noise.reset()

            for step in range(self.env.max_steps):
                actions = []
                for i, agent in enumerate(self.agents):
                    action = agent.get_action(states[i], add_noise=True)
                    actions.append(action)

                next_states, rewards, done = self.env.step(actions)

                for i in range(self.n_agents):
                    self.replay_buffer.push(
                        states[i],
                        actions[i],
                        rewards[i],
                        next_states[i],
                        done
                    )
                    episode_rewards[i] += rewards[i]

                states = next_states
                episode_reward += sum(rewards)

                if len(self.replay_buffer) >= batch_size:
                    for agent in self.agents:
                        agent.update(self.replay_buffer.buffer, self.agents)

                if done:
                    break

            self.episode_count += 1
            self.training_history.append({
                'episode': self.episode_count,
                'total_reward': episode_reward,
                'agent_rewards': episode_rewards.copy()
            })

            if episode % 1 == 0:  # 每轮都打印进度
                avg_reward = episode_reward / self.env.max_steps
                print(f"Episode {episode}: Avg Reward = {avg_reward:.2f}")

        return self.get_training_results()

    def get_training_results(self) -> Dict:
        if not self.training_history:
            return {'status': 'no training data'}

        recent_episodes = self.training_history[-100:]
        avg_reward = np.mean([ep['total_reward'] for ep in recent_episodes])

        return {
            'episodes': self.episode_count,
            'avg_reward_last_100': float(avg_reward),
            'history': self.training_history[-100:]
        }

    def save_model(self, path: str):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        model_data = {
            'agents': [
                {
                    'agent_id': agent.agent_id,
                    'actor_state_dict': agent.actor.state_dict(),
                    'critic_state_dict': agent.critic.state_dict()
                }
                for agent in self.agents
            ],
            'training_history': self.training_history
        }
        torch.save(model_data, path)

    def load_model(self, path: str):
        if not os.path.exists(path):
            return False
        model_data = torch.load(path)
        for i, agent_data in enumerate(model_data['agents']):
            if i < len(self.agents):
                self.agents[i].actor.load_state_dict(agent_data['actor_state_dict'])
                self.agents[i].critic.load_state_dict(agent_data['critic_state_dict'])
        self.training_history = model_data.get('training_history', [])
        return True


def create_mock_dispatch_data() -> Tuple[List[Dict], List[Dict], List[Dict]]:
    emergencies = [
        {'id': i, 'lng': 114.8 + np.random.rand() * 0.2, 'lat': 25.7 + np.random.rand() * 0.2,
         'alarm_level': random.choice(['高', '中', '低']), 'type': 'SOS'}
        for i in range(10)
    ]

    staff = [
        {'id': i, 'lng': 114.85 + np.random.rand() * 0.1, 'lat': 25.75 + np.random.rand() * 0.1,
         'skills': ['急救', '护理']}
        for i in range(5)
    ]

    roads = []

    return emergencies, staff, roads


def main():
    device = 'cpu'
    print("初始化 MADDPG 智能派单系统...")

    emergencies, staff, roads = create_mock_dispatch_data()

    print(f"初始化环境：{len(emergencies)} 个紧急事件，{len(staff)} 个工作人员")
    trainer = MADDPGTrainer(emergencies, staff, roads, device)

    print("开始训练 MADDPG 模型...")
    results = trainer.train(n_episodes=500)

    print("\n训练完成！")
    print(f"训练轮次: {results['episodes']}")
    print(f"最近100轮平均奖励: {results['avg_reward_last_100']:.2f}")

    print("\n获取最优派单方案...")
    assignments = trainer.env.get_optimal_assignments()
    for assignment in assignments:
        print(f"员工 {assignment['staff_id']} -> 紧急事件 {assignment['emergency_id']}, "
              f"评分: {assignment['score']:.2f}, 距离: {assignment['distance']:.4f}")

    return trainer, results, assignments


if __name__ == '__main__':
    main()
