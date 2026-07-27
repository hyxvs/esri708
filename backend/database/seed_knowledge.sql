INSERT INTO knowledge_base (id, name, type, title, content, created_at, updated_at) VALUES
(101, '养老服务政策指南', 'policy', '养老服务政策指南', '章贡区养老服务政策包括居家养老服务补贴、社区养老服务中心建设、智慧养老平台建设等。符合条件的老年人可申请每月200-500元的居家养老服务补贴。社区养老服务中心提供日间照料、助餐助浴、康复护理等服务。智慧养老平台通过物联网技术实现老年人健康监测、定位跟踪和紧急呼叫功能。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, updated_at = CURRENT_TIMESTAMP;

INSERT INTO knowledge_base (id, name, type, title, content, created_at, updated_at) VALUES
(102, '养老服务申请流程', 'process', '养老服务申请流程', '养老服务申请流程：1.老年人或家属到社区服务中心提出申请；2.提交身份证、户口簿、收入证明等材料；3.社区进行资格审核和公示；4.审核通过后签订服务协议；5.安排服务人员上门服务。紧急救助服务可通过一键呼叫设备或拨打服务热线400-xxx-xxxx进行申请。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, updated_at = CURRENT_TIMESTAMP;

INSERT INTO knowledge_base (id, name, type, title, content, created_at, updated_at) VALUES
(103, '养老服务质量标准', 'standard', '养老服务质量标准', '养老服务质量标准包括：服务人员资质要求、服务时间规范、服务内容标准、安全保障措施等。服务人员需持有养老护理员职业资格证书，定期接受培训。居家养老服务时间为每天8:00-20:00，紧急服务24小时响应。服务内容包括生活照料、健康护理、精神慰藉等方面。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, updated_at = CURRENT_TIMESTAMP;

INSERT INTO knowledge_base (id, name, type, title, content, created_at, updated_at) VALUES
(104, '应急响应流程', 'emergency', '应急响应流程', '应急响应流程：1.老年人触发告警设备或家属报警；2.智慧平台接收到告警信息并定位；3.系统自动通知最近的服务人员和医疗机构；4.服务人员在规定时间内到达现场；5.根据情况进行现场处理或转送到医院；6.事后进行回访和记录归档。应急响应时间目标：城区15分钟内到达，郊区30分钟内到达。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, updated_at = CURRENT_TIMESTAMP;

INSERT INTO knowledge_base (id, name, type, title, content, created_at, updated_at) VALUES
(105, '养老设施使用规定', 'regulation', '养老设施使用规定', '养老设施使用规定：社区养老服务中心开放时间为每日8:00-18:00，老年人凭身份证或服务卡进入。设施包括棋牌室、阅览室、康复室、餐厅等。使用康复设备需在工作人员指导下进行。餐厅提供助餐服务，每餐收费标准为8-15元。预约使用场地需提前1天联系社区服务中心。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, updated_at = CURRENT_TIMESTAMP;

SELECT 'Knowledge base seeded successfully' AS message;