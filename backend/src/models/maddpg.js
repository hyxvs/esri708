const { Pool } = require('../config/database');

class MADDPG {
    constructor() {
        this.initialized = false;
        this.model = null;
    }

    async initialize() {
        if (this.initialized) return { status: 'already_initialized' };
        this.initialized = true;
        return { status: 'initialized' };
    }

    predict(state) {
        const emergency = state.emergencies[0];
        const staffList = state.staff;
        
        if (!emergency || !staffList || staffList.length === 0) {
            return [];
        }

        const actions = staffList.map(staff => {
            const distance = this.calculateDistance(
                emergency.coordinates,
                staff.coordinates
            );
            const skillMatch = this.calculateSkillMatch(
                emergency.type,
                staff.skills
            );
            const workload = staff.activeTasks || 0;
            const distanceScore = Math.max(0, 1 - distance / 0.1);
            const score = (distanceScore * 0.5 + skillMatch * 0.5) * (1 - workload * 0.1);
            
            return {
                staffId: staff.id,
                score: Math.round(score * 100) / 100,
                distance: Math.round(distance * 1000) / 1000
            };
        });

        actions.sort((a, b) => b.score - a.score);
        return actions.slice(0, 5);
    }

    calculateDistance(coord1, coord2) {
        if (!coord1 || !coord2) return 999;
        const dx = coord1[0] - coord2[0];
        const dy = coord1[1] - coord2[1];
        return Math.sqrt(dx * dx + dy * dy);
    }

    calculateSkillMatch(emergencyType, staffSkills) {
        if (!staffSkills || staffSkills.length === 0) return 0.5;
        if (!emergencyType) return 0.5;
        
        const matchMap = {
            '跌倒': ['跌倒处理', '外伤处理', '急救'],
            'SOS': ['SOS响应', '紧急救援', '急救'],
            '越界': ['越界处理', '定位服务'],
            '走失': ['走失搜索', '定位服务'],
            '心跳异常': ['心脏急救', '医疗急救'],
            '中风': ['中风急救', '医疗急救'],
            '外伤': ['外伤处理', '急救'],
            '疾病': ['疾病处理', '医疗急救'],
            '情绪异常': ['心理疏导', '日常陪护']
        };
        
        const matchedSkills = matchMap[emergencyType] || ['日常陪护', '常规服务'];
        const intersection = staffSkills.filter(s => matchedSkills.includes(s));
        
        return intersection.length > 0 
            ? 0.8 + intersection.length * 0.1 
            : 0.4;
    }
}

module.exports = MADDPG;
