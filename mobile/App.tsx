import React, { useState } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  Image, 
  SafeAreaView, 
  StatusBar,
  Alert 
} from 'react-native';
import { 
  Home, 
  Video, 
  MapPin, 
  ShieldAlert, 
  Settings, 
  BatteryMedium, 
  Flame, 
  AlertTriangle,
  RotateCcw,
  Volume2
} from 'lucide-react-native';

export type UserRole = 'admin' | 'member'; // admin = Homeowner / Gia chủ, member = Family Member / Thành viên
export type MobileTab = 'home' | 'camera' | 'map' | 'incidents' | 'settings';

export default function MobileApp() {
  const [activeTab, setActiveTab] = useState<MobileTab>('home');
  const [role, setRole] = useState<UserRole>('admin');

  const renderContent = () => {
    switch (activeTab) {
      case 'home':
        return (
          <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
            {/* 1. Header Card (Homeowner & Robot Info) */}
            <View style={styles.heroCard}>
              <View style={styles.heroHeader}>
                <Image 
                  source={{ uri: role === 'admin' 
                    ? 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80'
                    : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80'
                  }} 
                  style={styles.avatar} 
                />
                <View style={styles.userInfo}>
                  <Text style={styles.roleTag}>
                    {role === 'admin' ? 'GIA CHỦ (HOMEOWNER)' : 'THÀNH VIÊN (MEMBER)'}
                  </Text>
                  <Text style={styles.userName}>
                    {role === 'admin' ? 'Luan H. Bao Khang' : 'Bảo Châu'}
                  </Text>
                </View>
                <View style={styles.statusBadge}>
                  <View style={styles.activeDot} />
                  <Text style={styles.statusText}>Đang tuần tra</Text>
                </View>
              </View>

              {/* Robot Mini Stats */}
              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>PIN ROBOT</Text>
                  <Text style={styles.statValue}>88%</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>VỊ TRÍ</Text>
                  <Text style={styles.statValue}>Phòng Khách</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>NHIỆT ĐỘ</Text>
                  <Text style={styles.statValue}>27.4°C</Text>
                </View>
              </View>
            </View>

            {/* 2. Emergency Alert Banner */}
            <TouchableOpacity 
              style={styles.alertBanner}
              onPress={() => setActiveTab('incidents')}
              activeOpacity={0.8}
            >
              <View style={styles.alertIcon}>
                <AlertTriangle size={18} color="#FFFFFF" />
              </View>
              <View style={styles.alertTextWrapper}>
                <Text style={styles.alertTitle}>Chuyển động lạ tại Cửa Ban Công</Text>
                <Text style={styles.alertSub}>10 phút trước • Khu A Tầng 1</Text>
              </View>
              <View style={styles.alertBtn}>
                <Text style={styles.alertBtnText}>Xem</Text>
              </View>
            </TouchableOpacity>

            {/* 3. Quick Actions Grid */}
            <Text style={styles.sectionTitle}>Tác Vụ Nhanh Robot</Text>
            <View style={styles.actionGrid}>
              <TouchableOpacity 
                style={styles.actionCard}
                onPress={() => setActiveTab('camera')}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#EFF6FF' }]}>
                  <Video size={20} color="#2563EB" />
                </View>
                <Text style={styles.actionCardTitle}>Camera Live</Text>
                <Text style={styles.actionCardSub}>4K Stream AI</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.actionCard}
                onPress={() => setActiveTab('map')}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#ECFDF5' }]}>
                  <MapPin size={20} color="#059669" />
                </View>
                <Text style={styles.actionCardTitle}>Bản Đồ</Text>
                <Text style={styles.actionCardSub}>Nav2 Waypoints</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.actionCard}
                onPress={() => Alert.alert('Báo động', 'Đã kích hoạt còi báo động 105dB trên robot!')}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#FFFBEB' }]}>
                  <Volume2 size={20} color="#D97706" />
                </View>
                <Text style={styles.actionCardTitle}>Hú Còi Báo</Text>
                <Text style={styles.actionCardSub}>Âm lượng 105dB</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.actionCard}
                onPress={() => Alert.alert('Về sạc', 'Robot đang quay về Dock sạc tự động.')}
              >
                <View style={[styles.actionIconBox, { backgroundColor: '#FAF5FF' }]}>
                  <RotateCcw size={20} color="#9333EA" />
                </View>
                <Text style={styles.actionCardTitle}>Về Trạm Sạc</Text>
                <Text style={styles.actionCardSub}>Auto-Docking</Text>
              </TouchableOpacity>
            </View>

            {/* 4. Sensor Summary Card */}
            <View style={styles.sensorCard}>
              <View style={styles.sensorHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Flame size={18} color="#EA580C" />
                  <Text style={styles.sensorTitle}>Cảm Biến Khói & Cháy</Text>
                </View>
                <View style={styles.safeTag}>
                  <Text style={styles.safeTagText}>AN TOÀN</Text>
                </View>
              </View>

              <View style={styles.sensorRow}>
                <View style={styles.sensorItem}>
                  <Text style={styles.sensorItemLabel}>NỒNG ĐỘ KHÓI</Text>
                  <Text style={styles.sensorItemValue}>110 PPM</Text>
                </View>
                <View style={styles.sensorItem}>
                  <Text style={styles.sensorItemLabel}>CẢM BIẾN LỬA</Text>
                  <Text style={[styles.sensorItemValue, { color: '#059669' }]}>Không phát hiện</Text>
                </View>
              </View>
            </View>
          </ScrollView>
        );

      case 'camera':
      case 'map':
      case 'incidents':
      case 'settings':
        return (
          <View style={styles.placeholderContainer}>
            <View style={styles.placeholderIconBox}>
              {activeTab === 'camera' && <Video size={32} color="#2563EB" />}
              {activeTab === 'map' && <MapPin size={32} color="#059669" />}
              {activeTab === 'incidents' && <ShieldAlert size={32} color="#DC2626" />}
              {activeTab === 'settings' && <Settings size={32} color="#9333EA" />}
            </View>
            <Text style={styles.placeholderTitle}>
              {activeTab === 'camera' && 'Màn Hình Camera Trực Tiếp'}
              {activeTab === 'map' && 'Màn Hình Bản Đồ & Điều Hướng'}
              {activeTab === 'incidents' && 'Nhật Ký Sự Cố & Cảnh Báo'}
              {activeTab === 'settings' && 'Cài Đặt & Cấu Hình Ứng Dụng'}
            </Text>
            <View style={styles.devTag}>
              <Text style={styles.devTagText}>🚧 TÍNH NĂNG ĐANG PHÁT TRIỂN</Text>
            </View>
            <Text style={styles.placeholderSub}>
              Màn hình này đang được thiết lập theo cấu trúc chuẩn React Native + Expo. Bạn có thể cung cấp thêm yêu cầu chi tiết cho từng màn hình ở các bước tiếp theo.
            </Text>
          </View>
        );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      
      {/* Role Switcher Demo Top Bar */}
      <View style={styles.topRoleBar}>
        <Text style={styles.topLogo}>HSMIBot Expo</Text>
        <View style={styles.roleToggleGroup}>
          <TouchableOpacity 
            style={[styles.roleBtn, role === 'admin' && styles.roleBtnActive]}
            onPress={() => setRole('admin')}
          >
            <Text style={[styles.roleBtnText, role === 'admin' && styles.roleBtnTextActive]}>Admin</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.roleBtn, role === 'member' && styles.roleBtnActive]}
            onPress={() => setRole('member')}
          >
            <Text style={[styles.roleBtnText, role === 'member' && styles.roleBtnTextActive]}>Member</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main View Area */}
      <View style={styles.mainView}>
        {renderContent()}
      </View>

      {/* Bottom 5 Navigation Tabs */}
      <View style={styles.bottomNav}>
        <TouchableOpacity 
          style={styles.navItem} 
          onPress={() => setActiveTab('home')}
        >
          <Home size={22} color={activeTab === 'home' ? '#2563EB' : '#94A3B8'} />
          <Text style={[styles.navText, activeTab === 'home' && styles.navTextActive]}>Trang chủ</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.navItem} 
          onPress={() => setActiveTab('camera')}
        >
          <Video size={22} color={activeTab === 'camera' ? '#2563EB' : '#94A3B8'} />
          <Text style={[styles.navText, activeTab === 'camera' && styles.navTextActive]}>Camera</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.navItem} 
          onPress={() => setActiveTab('map')}
        >
          <MapPin size={22} color={activeTab === 'map' ? '#2563EB' : '#94A3B8'} />
          <Text style={[styles.navText, activeTab === 'map' && styles.navTextActive]}>Bản đồ</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.navItem} 
          onPress={() => setActiveTab('incidents')}
        >
          <ShieldAlert size={22} color={activeTab === 'incidents' ? '#2563EB' : '#94A3B8'} />
          <Text style={[styles.navText, activeTab === 'incidents' && styles.navTextActive]}>Nhật ký</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.navItem} 
          onPress={() => setActiveTab('settings')}
        >
          <Settings size={22} color={activeTab === 'settings' ? '#2563EB' : '#94A3B8'} />
          <Text style={[styles.navText, activeTab === 'settings' && styles.navTextActive]}>Cài đặt</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topRoleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  topLogo: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  roleToggleGroup: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 2,
  },
  roleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  roleBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  roleBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  roleBtnTextActive: {
    color: '#2563EB',
  },
  mainView: {
    flex: 1,
  },
  scrollContainer: {
    padding: 16,
    paddingBottom: 24,
  },
  heroCard: {
    backgroundColor: '#2563EB',
    borderRadius: 24,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    marginRight: 10,
  },
  userInfo: {
    flex: 1,
  },
  roleTag: {
    fontSize: 9,
    fontWeight: '800',
    color: '#BFDBFE',
  },
  userName: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34D399',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
  },
  statBox: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 9,
    color: '#BFDBFE',
    fontWeight: '700',
  },
  statValue: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 2,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 18,
    padding: 12,
    marginBottom: 16,
  },
  alertIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  alertTextWrapper: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991B1B',
  },
  alertSub: {
    fontSize: 10,
    color: '#DC2626',
    marginTop: 1,
  },
  alertBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  alertBtnText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
    marginBottom: 10,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  actionCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  actionIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  actionCardTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  actionCardSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  sensorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sensorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  sensorTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  safeTag: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  safeTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#065F46',
  },
  sensorRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  sensorItem: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 12,
  },
  sensorItemLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
  },
  sensorItemValue: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  placeholderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  placeholderIconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  placeholderTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0F172A',
    marginBottom: 8,
  },
  devTag: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 12,
  },
  devTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
  placeholderSub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    height: 60,
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    marginTop: 2,
  },
  navTextActive: {
    color: '#2563EB',
    fontWeight: '900',
  },
});
